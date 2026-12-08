import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
    getMcpResourceCatalog,
    getMcpToolCatalog,
    getMcpToolNamesByDomain,
    getMcpTools,
    type McpExposure,
} from '../../app/api/mcp/catalog';

describe('MCP catalog contract scaffold', () => {
    test('exposes the current directories tool names in catalog order', () => {
        assert.deepEqual(getMcpToolNamesByDomain('directories'), [
            'directories/get-plants',
            'directories/get-plant',
            'directories/get-plant-sorts',
            'directories/search-entities',
            'directories/get-operations',
            'directories/get-seeds',
        ]);
    });

    test('exposes garden composition alongside raised-bed context tools', () => {
        assert.deepEqual(getMcpToolNamesByDomain('gardens'), [
            'gardens/list-gardens',
            'gardens/list-raised-beds',
            'gardens/get-garden-composition',
            'gardens/get-raised-bed-fields',
            'gardens/list-operations',
            'gardens/get-lifecycle-context',
            'gardens/get-raised-bed-ai-history',
        ]);
    });

    test('keeps excluded tools out of the public catalog', () => {
        assert.equal(
            getMcpToolCatalog().some((tool) => tool.exposure === 'excluded'),
            false,
        );
    });

    test('keeps public catalog data anonymous and user data authenticated', () => {
        const exposures = new Map<string, McpExposure>(
            getMcpToolCatalog().map((tool) => [tool.name, tool.exposure]),
        );

        for (const toolName of [
            'directories/get-plants',
            'directories/get-plant',
            'directories/get-plant-sorts',
            'directories/search-entities',
            'directories/get-operations',
            'directories/get-seeds',
            'commerce/get-products',
            'commerce/search-products',
            'commerce/get-product',
        ]) {
            assert.equal(exposures.get(toolName), 'public-read');
        }

        for (const toolName of [
            'gardens/list-gardens',
            'gardens/list-raised-beds',
            'gardens/get-garden-composition',
            'gardens/get-raised-bed-fields',
            'gardens/list-operations',
            'gardens/get-lifecycle-context',
            'gardens/get-raised-bed-ai-history',
            'commerce/get-cart',
        ]) {
            assert.equal(exposures.get(toolName), 'auth-read');
        }

        assert.equal(exposures.get('commerce/add-to-cart'), 'auth-mutation');
        assert.equal(
            exposures.get('commerce/add-operation-to-cart'),
            'auth-mutation',
        );
        assert.equal(
            exposures.get('commerce/update-cart-item'),
            'auth-mutation',
        );
    });

    test('publishes accurate review annotations for every tool', () => {
        const tools = getMcpTools();

        assert.equal(tools.length, getMcpToolCatalog().length);
        for (const tool of tools) {
            assert.equal(tool.annotations.openWorldHint, false);
            assert.equal(
                tool.annotations.readOnlyHint,
                ![
                    'commerce/add-to-cart',
                    'commerce/add-operation-to-cart',
                    'commerce/update-cart-item',
                ].includes(tool.name),
            );
            assert.equal(
                tool.annotations.destructiveHint,
                tool.name === 'commerce/update-cart-item',
            );
        }
    });

    test('publishes the required arguments for every tool', () => {
        const tools = getMcpTools();
        assert.deepEqual(
            Object.fromEntries(
                tools.map(({ name, inputSchema }) => [
                    name,
                    [...inputSchema.required].sort(),
                ]),
            ),
            {
                'directories/get-plants': [],
                'directories/get-plant': ['plantName'],
                'directories/get-plant-sorts': [],
                'directories/search-entities': ['query'],
                'directories/get-operations': [],
                'directories/get-seeds': [],
                'gardens/list-gardens': [],
                'gardens/list-raised-beds': ['gardenId'],
                'gardens/get-garden-composition': ['gardenId'],
                'gardens/get-raised-bed-fields': ['gardenId', 'raisedBedId'],
                'gardens/list-operations': ['gardenId'],
                'gardens/get-lifecycle-context': ['gardenId'],
                'gardens/get-raised-bed-ai-history': [
                    'gardenId',
                    'raisedBedId',
                ],
                'commerce/get-products': [],
                'commerce/search-products': [],
                'commerce/get-product': ['productId'],
                'commerce/get-cart': [],
                'commerce/add-to-cart': ['productId'],
                'commerce/add-operation-to-cart': [
                    'operationId',
                    'raisedBedId',
                ],
                'commerce/update-cart-item': ['cartItemId', 'quantity'],
            },
        );
        for (const { name, inputSchema } of tools) {
            assert.equal(inputSchema.type, 'object', name);
            for (const key of inputSchema.required) {
                assert.ok(
                    Object.hasOwn(inputSchema.properties, key),
                    `${name}: ${key}`,
                );
            }
        }
    });

    test('publishes argument types, item types, limits, and defaults', () => {
        const tools = new Map(
            getMcpTools().map(({ name, inputSchema }) => [name, inputSchema]),
        );
        const search = tools.get('directories/search-entities');
        assert.deepEqual(search?.properties.query, {
            type: 'string',
            minLength: 1,
        });
        assert.partialDeepStrictEqual(search?.properties.entityTypes, {
            type: 'array',
            items: { type: 'string' },
        });
        assert.deepEqual(search?.properties.limit, {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 20,
        });
        assert.deepEqual(
            tools.get('directories/get-plant')?.properties.includeSorts,
            { type: 'boolean', default: false },
        );
        assert.partialDeepStrictEqual(
            tools.get('gardens/list-raised-beds')?.properties.gardenId,
            { type: 'integer', exclusiveMinimum: 0 },
        );
        assert.partialDeepStrictEqual(
            tools.get('commerce/add-operation-to-cart')?.properties
                .positionIndex,
            {
                type: 'integer',
                minimum: 0,
                description:
                    'Zero-based index of the field. Required for plant operations.',
            },
        );
        assert.deepEqual(tools.get('commerce/get-cart')?.properties, {});
    });

    test('describes limit, cursor and page output on each paginated tool', () => {
        const paginatedTools = getMcpTools().filter(
            (tool) => tool.outputSchema,
        );
        assert.equal(paginatedTools.length, 11);
        for (const tool of paginatedTools) {
            assert.partialDeepStrictEqual(tool.inputSchema.properties.limit, {
                type: 'integer',
            });
            assert.partialDeepStrictEqual(tool.inputSchema.properties.cursor, {
                type: 'string',
            });
            assert.equal(tool.inputSchema.required.includes('cursor'), false);
            assert.equal(tool.inputSchema.required.includes('limit'), false);
            assert.equal(tool.inputSchema.properties.offset, undefined);
            assert.ok(tool.outputSchema?.required.includes('items'));
            assert.ok(tool.outputSchema?.required.includes('nextCursor'));
            assert.deepEqual(tool.outputSchema?.properties.nextCursor.type, [
                'string',
                'null',
            ]);
        }
    });

    test('derives cart ownership from authentication instead of public inputs', () => {
        for (const toolName of [
            'commerce/get-cart',
            'commerce/add-to-cart',
            'commerce/add-operation-to-cart',
            'commerce/update-cart-item',
        ]) {
            const tool = getMcpTools().find(
                (candidate) => candidate.name === toolName,
            );
            assert.ok(tool);
            assert.equal('userId' in tool.inputSchema.properties, false);
        }
    });

    test('documents static directory resource metadata', () => {
        assert.deepEqual(
            getMcpResourceCatalog().map((resource) => ({
                name: resource.name,
                exposure: resource.exposure,
                mimeType: resource.mimeType,
                uri: 'uri' in resource ? resource.uri : undefined,
                uriTemplate:
                    'uriTemplate' in resource
                        ? resource.uriTemplate
                        : undefined,
            })),
            [
                {
                    name: 'Directory entity types',
                    exposure: 'public-read',
                    mimeType: 'application/json',
                    uri: 'gredice://directories/entity-types',
                    uriTemplate: undefined,
                },
                {
                    name: 'Directory entity schema',
                    exposure: 'public-read',
                    mimeType: 'application/json',
                    uri: undefined,
                    uriTemplate:
                        'gredice://directories/entity-types/{entityTypeName}',
                },
            ],
        );
    });
});
