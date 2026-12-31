import { toOpenAPISchema } from '@standard-community/standard-openapi';
import type { OpenAPIV3_1 } from 'openapi-types';
import type { z } from 'zod';
import { sessionCookieName } from '../auth/sessionConfig';
import type { ApiDescription, ApiRoute } from './apiRoute';

export { validator } from './apiRoute';

type StandardSchema = ApiRoute['validation'][number]['schema'];
type Schema = OpenAPIV3_1.SchemaObject | OpenAPIV3_1.ReferenceObject;
type Components = NonNullable<OpenAPIV3_1.ComponentsObject['schemas']>;
type Direction = 'input' | 'output';
type DocumentRoute = { method: string; path: string; route: ApiRoute };

export function describeRoute(
    description: ApiDescription['description'],
): ApiDescription {
    return { description };
}

class SchemaResolver {
    constructor(readonly schema: StandardSchema) {}
}

export function resolver(schema: StandardSchema) {
    return new SchemaResolver(schema);
}

const validationError = {
    description: 'Validation Error',
    content: {
        'application/json': {
            schema: {
                type: 'object',
                properties: {
                    success: { type: 'boolean', enum: [false] },
                    error: { type: 'array', items: {} },
                    data: {},
                },
                required: ['success', 'error', 'data'],
            },
        },
    },
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const dateAsString: NonNullable<
    Parameters<typeof z.toJSONSchema>[1]
>['override'] = ({ zodSchema, jsonSchema }) => {
    if (zodSchema._zod.def.type === 'date') {
        jsonSchema.type = 'string';
        jsonSchema.format = 'date-time';
    }
};

async function convertSchema(
    schema: StandardSchema,
    direction: Direction,
    schemas: Components,
) {
    const result = await toOpenAPISchema(schema, {
        io: direction,
        options:
            schema['~standard'].vendor === 'zod'
                ? { unrepresentable: 'any', override: dateAsString }
                : undefined,
    });
    Object.assign(schemas, result.components?.schemas);
    return result.schema;
}

async function resolveDocumentation(
    item: unknown,
    direction: Direction,
    schemas: Components,
): Promise<unknown> {
    if (item instanceof SchemaResolver)
        return convertSchema(item.schema, direction, schemas);
    if (Array.isArray(item)) {
        return Promise.all(
            item.map((value) =>
                resolveDocumentation(value, direction, schemas),
            ),
        );
    }
    if (!isRecord(item)) return item;
    return Object.fromEntries(
        await Promise.all(
            Object.entries(item).map(async ([key, value]) => [
                key,
                await resolveDocumentation(
                    value,
                    key === 'responses' ? 'output' : direction,
                    schemas,
                ),
            ]),
        ),
    );
}

function resolveReference(schema: Schema, schemas: Components) {
    if (typeof schema === 'boolean') return undefined;
    if (!('$ref' in schema)) return schema;
    const name = schema.$ref
        .split('/')
        .at(-1)
        ?.replaceAll('~1', '/')
        .replaceAll('~0', '~');
    const target = name ? schemas[name] : undefined;
    return typeof target === 'object' && !('$ref' in target)
        ? target
        : undefined;
}

function parametersFromSchema(
    schema: Schema,
    schemas: Components,
    location: 'path' | 'query' | 'header',
) {
    const object = resolveReference(schema, schemas);
    return Object.entries(object?.properties ?? {}).map(([name, schema]) => {
        const property = resolveReference(schema, schemas);
        const description = property?.description;
        const deprecated = property?.deprecated;
        const schemaWithoutAnnotations =
            typeof schema === 'boolean' || '$ref' in schema
                ? schema
                : { ...schema, description: undefined, deprecated: undefined };
        return {
            in: location,
            name,
            schema: schemaWithoutAnnotations,
            ...(location === 'path' || object?.required?.includes(name)
                ? { required: true }
                : {}),
            ...(description ? { description } : {}),
            ...(deprecated ? { deprecated } : {}),
        };
    });
}

function needsRequestBody(schema: Schema, schemas: Components) {
    const object = resolveReference(schema, schemas);
    return (
        !object ||
        ![object.type].flat().includes('object') ||
        Boolean(object.required?.length || object.minProperties) ||
        ['allOf', 'anyOf', 'oneOf', 'not', 'if'].some((key) => key in object)
    );
}

function pascalCase(text: string) {
    return text
        .split(/[\W_]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join('');
}

function describePath(path: string, method: string) {
    const names: string[] = [];
    let operationId = method;
    const pathItem = path
        .split('/')
        .map((segment) => {
            if (!segment.startsWith(':')) {
                operationId += pascalCase(segment);
                return segment;
            }
            const name = segment.slice(1).split('{')[0];
            names.push(name);
            operationId += `By${pascalCase(name)}`;
            return `{${name}}`;
        })
        .join('/');
    return {
        names,
        operationId: path === '/' ? `${method}Index` : operationId,
        pathItem,
    };
}

export async function generateApiDocument(
    title: string,
    basePath: string,
    routes: ReadonlyArray<DocumentRoute>,
) {
    const paths: Record<string, Record<string, unknown>> = {};
    const schemas: Components = {};
    const operationIds = new Set<string>();

    for (const { method: rawMethod, path, route } of routes) {
        const method = rawMethod.toLowerCase();
        if (
            method === 'options' ||
            route.documentation?.hide === true ||
            (!route.documentation && route.validation.length === 0)
        )
            continue;

        const { names, operationId, pathItem } = describePath(path, method);
        const documentation = await resolveDocumentation(
            route.documentation,
            'input',
            schemas,
        );
        const {
            hide: _hide,
            responses: declaredResponses,
            parameters: declaredParameters,
            requestBody: declaredRequestBody,
            ...details
        } = isRecord(documentation) ? documentation : {};
        const parameters = Array.isArray(declaredParameters)
            ? [...declaredParameters]
            : [];
        let requestBody = declaredRequestBody;

        for (const { target, schema } of route.validation) {
            const converted = await convertSchema(schema, 'input', schemas);
            if (target === 'json') {
                const declared = isRecord(requestBody) ? requestBody : {};
                requestBody = {
                    ...(needsRequestBody(converted, schemas)
                        ? { required: true }
                        : {}),
                    ...declared,
                    content: {
                        ...(isRecord(declared.content) ? declared.content : {}),
                        'application/json': { schema: converted },
                    },
                };
                continue;
            }
            parameters.push(
                ...parametersFromSchema(
                    converted,
                    schemas,
                    target === 'param' ? 'path' : target,
                ),
            );
        }

        for (const name of names) {
            if (
                !parameters.some(
                    (param) =>
                        isRecord(param) &&
                        param.in === 'path' &&
                        param.name === name,
                )
            ) {
                parameters.push({
                    in: 'path',
                    name,
                    required: true,
                    schema: { type: 'string' },
                });
            }
        }

        const responses =
            isRecord(declaredResponses) &&
            Object.keys(declaredResponses).length > 0
                ? { ...declaredResponses }
                : { 200: { description: 'Successful response' } };
        if (route.validation.length > 0 && !Object.hasOwn(responses, '400'))
            Object.assign(responses, { 400: validationError });

        const desiredId =
            typeof details.operationId === 'string'
                ? details.operationId
                : operationId;
        let id = desiredId;
        for (let suffix = 2; operationIds.has(id); suffix++)
            id = `${desiredId}${suffix}`;
        operationIds.add(id);
        paths[pathItem] ??= {};
        paths[pathItem][method] = {
            ...details,
            operationId: id,
            ...(parameters.length ? { parameters } : {}),
            ...(requestBody !== undefined ? { requestBody } : {}),
            responses,
        };
    }

    return {
        openapi: '3.1.0',
        info: {
            title,
            version: '1.0.0',
            description:
                'Security schemes are defined for authenticated endpoints (cookieAuth and bearerAuth).',
        },
        servers: [
            {
                url: `https://api.gredice.com/api/${basePath}`,
                description: 'Production server',
            },
            {
                url: `https://api.gredice.test/api/${basePath}`,
                description: 'Local development server',
            },
        ],
        paths,
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                    description: 'Use access token when calling API directly.',
                },
                cookieAuth: {
                    type: 'apiKey',
                    in: 'cookie',
                    name: sessionCookieName,
                    description: 'Session cookie used by web clients.',
                },
            },
            ...(Object.keys(schemas).length ? { schemas } : {}),
        },
    };
}
