import { maximumCursorLength } from '@gredice/js/pagination';
import type { OpenAPIV3_1 } from 'openapi-types';
import { paginationSchema } from '../http/pagination';

export function directoryPaginationParameters(
    defaultLimit = 50,
    maximum = 100,
) {
    return [
        {
            name: 'limit',
            in: 'query',
            schema: {
                type: 'integer',
                minimum: 1,
                maximum,
                default: defaultLimit,
            },
            description: 'Maximum number of items on this page.',
        },
        {
            name: 'cursor',
            in: 'query',
            schema: {
                type: 'string',
                minLength: 1,
                maxLength: maximumCursorLength,
                pattern: '^[A-Za-z0-9_-]+$',
            },
            description:
                'Continuation token from nextCursor. Omit for the first page. Keep the same filters and sort while paging.',
        },
    ] satisfies OpenAPIV3_1.ParameterObject[];
}

export const communityEditHistoryItemSchema = {
    type: 'object',
    required: [
        'id',
        'status',
        'kind',
        'title',
        'context',
        'changeLabels',
        'publicPath',
        'submitterMessage',
        'createdAt',
        'reviewedAt',
        'appliedAt',
    ],
    properties: {
        id: { type: 'integer' },
        status: {
            type: 'string',
            enum: [
                'pending',
                'approved',
                'applied',
                'canceled',
                'conflicted',
                'rejected',
            ],
        },
        kind: { type: 'string', enum: ['edit', 'suggestion'] },
        title: { type: 'string' },
        context: { type: ['string', 'null'] },
        changeLabels: { type: 'array', items: { type: 'string' } },
        publicPath: { type: 'string' },
        submitterMessage: { type: ['string', 'null'] },
        createdAt: { type: 'string', format: 'date-time' },
        reviewedAt: { type: ['string', 'null'], format: 'date-time' },
        appliedAt: { type: ['string', 'null'], format: 'date-time' },
    },
} satisfies OpenAPIV3_1.SchemaObject;

export function directoryPaginationSchema(
    item:
        | Exclude<OpenAPIV3_1.SchemaObject, boolean>
        | OpenAPIV3_1.ReferenceObject,
    metadata?: Record<string, Exclude<OpenAPIV3_1.SchemaObject, boolean>>,
): OpenAPIV3_1.SchemaObject {
    const schema = paginationSchema(item, metadata);
    return {
        ...schema,
        properties: {
            ...schema.properties,
            nextCursor: {
                ...schema.properties.nextCursor,
                type: [...schema.properties.nextCursor.type],
            },
        },
    };
}

export function directoryPaginationResponse(schemaName: string) {
    return {
        200: {
            description: 'One page of results.',
            content: {
                'application/json': {
                    schema: { $ref: `#/components/schemas/${schemaName}` },
                },
            },
        },
        400: { description: 'Invalid page limit, cursor, or query filters.' },
    };
}
