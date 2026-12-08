import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { describeRoute, generateApiDocument, validator } from './apiOpenApi';
import { defineApiRoute } from './apiRoute';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from './pagination';

const fixture = defineApiRoute()(
    '/list',
    describeRoute({ responses: paginationResponse({ type: 'integer' }) }),
    validator(
        'query',
        z.object({
            ...paginationQuery(2, 4),
            group: z.enum(['a', 'b']).default('a'),
        }),
    ),
    (context) => {
        const { cursor, limit, group } = context.req.valid('query');
        const codec = cursorCodec(group, z.number().int());
        const after = cursor === undefined ? 0 : codec.decode(cursor);
        const rows = [1, 2, 3, 4].filter((value) => value > after);
        return context.json(cursorPage(rows, limit, codec.encode));
    },
);

test('page cursors use the last visible item, accept new limits, and reject scope changes', async () => {
    const first = await fixture.request('/list');
    assert.equal(first.status, 200);
    const page = await first.json();
    assert.deepEqual(page.items, [1, 2]);
    assert.equal(typeof page.nextCursor, 'string');
    const second = await fixture.request(
        `/list?limit=4&cursor=${page.nextCursor}`,
    );
    assert.deepEqual(await second.json(), { items: [3, 4], nextCursor: null });
    for (const path of [
        '/list?cursor=a',
        '/list?limit=5',
        '/list?limit=1&limit=2',
        `/list?group=b&cursor=${page.nextCursor}`,
    ]) {
        assert.equal((await fixture.request(path)).status, 400);
    }
});

test('OpenAPI describes both paging inputs and the required response fields', async () => {
    const document = await generateApiDocument('Fixture', 'fixture', [
        { method: 'get', path: '/list', route: fixture },
    ]);
    const operation = z
        .object({ parameters: z.unknown(), responses: z.unknown() })
        .parse(document.paths['/list']?.get);
    const pagingParameters = z
        .array(
            z.object({
                name: z.string(),
                schema: z.object({
                    type: z.string(),
                    minimum: z.number().optional(),
                    maximum: z.number().optional(),
                    default: z.unknown().optional(),
                }),
            }),
        )
        .parse(operation.parameters);
    assert.deepEqual(
        pagingParameters.find((param) => param.name === 'limit')?.schema,
        {
            type: 'integer',
            minimum: 1,
            maximum: 4,
            default: 2,
        },
    );
    assert.equal(
        pagingParameters.find((param) => param.name === 'cursor')?.schema.type,
        'string',
    );
    const response = z
        .object({
            200: z.object({
                content: z.object({
                    'application/json': z.object({
                        schema: z.object({
                            required: z.array(z.string()),
                            properties: z.object({
                                nextCursor: z.object({
                                    type: z.array(z.string()),
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        })
        .parse(operation.responses);
    const schema = response[200].content['application/json'].schema;
    assert.deepEqual(schema.required, ['items', 'nextCursor']);
    assert.deepEqual(schema.properties.nextCursor.type, ['string', 'null']);
});
