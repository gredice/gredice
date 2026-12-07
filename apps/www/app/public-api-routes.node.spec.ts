import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import {
    searchRateLimitPolicy,
    searchRateLimitRequests,
} from '../lib/public-api/publicApi.ts';
import * as discovery from './api/route.ts';
import * as missing from './api/v1/[[...path]]/route.ts';
import * as openApi from './openapi.json/route.ts';

const redis = {
    async eval(_script: string, _keys: string[], _args: number[]) {
        return 1;
    },
};
mock.module('@gredice/storage', {
    exports: {
        redisCacheKeyForEnvironment: (key: string) => `test:${key}`,
        redisFailFastClient: () => redis,
    },
});
const search = await import('./api/v1/search/route.ts');

const origin = 'https://www.gredice.com';

function searchRequest(query = '', method = 'GET') {
    return new Request(`${origin}/api/v1/search${query}`, {
        method,
        headers: {
            Authorization: 'Bearer test-credential',
            Cookie: 'session=test-session',
        },
    });
}

async function assertProblem(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    assert.equal(
        response.headers.get('Content-Type'),
        'application/problem+json',
    );
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(response.headers.get('Link') ?? '', /<\/openapi\.json>/);
    const body = await response.json();
    assert.equal(body.type, 'about:blank');
    assert.equal(body.status, status);
    assert.equal(body.code, code);
    assert.ok(body.title);
    assert.ok(body.detail);
    assert.ok(body.resolution);
    return body;
}

test('discovery and the versioned OpenAPI description link to the same API', async () => {
    const discoveryResponse = discovery.GET();
    assert.equal(discoveryResponse.status, 200);
    assert.match(
        discoveryResponse.headers.get('Link') ?? '',
        /<\/openapi\.json>; rel="service-desc"/,
    );
    assert.match(
        discoveryResponse.headers.get('Link') ?? '',
        /<\/docs>; rel="service-doc"/,
    );
    const entry = await discoveryResponse.json();
    assert.equal(entry.authentication, 'none');
    assert.equal(entry.openApiUrl, '/openapi.json');
    assert.equal(entry.searchUrl, '/api/v1/search');

    const document = openApi.GET();
    assert.equal(document.status, 200);
    assert.equal(document.headers.get('Content-Type'), 'application/json');
    const spec = await document.json();
    assert.equal(spec.openapi, '3.1.1');
    assert.equal(spec.info.version, entry.version);
    assert.equal(spec.servers[0].url, origin);
    assert.equal(spec.externalDocs.url, `${origin}/docs`);
    assert.match(spec.info.description, /hobby projects/);
    assert.match(spec.info.description, /No authentication is required\./);
    assert.ok(spec.info.description.includes(`${origin}/docs/api-versioning`));
    assert.deepEqual(spec.security, []);
    const discoveryOperation = spec.paths['/api'].get;
    const searchOperation = spec.paths[entry.searchUrl].get;
    assert.equal(discoveryOperation.operationId, 'discoverPublicApi');
    assert.equal(searchOperation.operationId, 'searchPublishedDirectory');
    for (const operation of [discoveryOperation, searchOperation]) {
        assert.match(operation.description, /\S/);
        assert.equal(
            operation.responses[200].content['application/json'].schema.type,
            'object',
        );
    }
    assert.deepEqual(discoveryOperation.parameters ?? [], []);
    const discoverySchema =
        discoveryOperation.responses[200].content['application/json'].schema;
    assert.deepEqual(
        discoverySchema.required.toSorted(),
        Object.keys(entry).sort(),
    );
    assert.equal(discoverySchema.properties.searchUrl.type, 'string');
    assert.equal(discoverySchema.properties.authentication.const, 'none');
    const queryParameter = searchOperation.parameters.find(
        (parameter: { name: string }) => parameter.name === 'q',
    );
    assert.equal(queryParameter.required, true);
    assert.equal(queryParameter.schema.type, 'string');
    const cursorParameter = searchOperation.parameters.find(
        (parameter: { name: string }) => parameter.name === 'cursor',
    );
    assert.equal(cursorParameter.schema.type, 'string');
    const searchSchema =
        searchOperation.responses[200].content['application/json'].schema;
    assert.deepEqual(searchSchema, spec.components.schemas.DirectorySearch);
    assert.equal(searchSchema.type, 'object');
    assert.equal(searchSchema.properties.items.type, 'array');
    assert.ok(searchSchema.required.includes('nextCursor'));
    assert.deepEqual(searchSchema.properties.nextCursor.type, [
        'string',
        'null',
    ]);
    assert.equal(
        searchSchema.properties.items.items.$ref,
        '#/components/schemas/DirectorySearchResult',
    );
    assert.equal(
        spec.components.schemas.DirectorySearchResult.properties.href.type,
        'string',
    );
    for (const status of [400, 429, 503]) {
        assert.deepEqual(searchOperation.responses[status].content, {
            'application/problem+json': {
                schema: { $ref: '#/components/schemas/Problem' },
            },
        });
    }
    assert.equal(
        searchOperation.responses[200].headers['RateLimit-Policy'].example,
        searchRateLimitPolicy,
    );
    assert.equal(
        searchOperation.responses[429].headers['Retry-After'].schema.type,
        'string',
    );
});

test('keyless directory search forwards supported parameters only and returns published results', async (context) => {
    const results = [
        {
            entityType: 'plant',
            title: 'Rajčica',
            href: `${origin}/biljke/rajcica`,
        },
    ];
    const payload = {
        query: 'rajčica',
        nextCursor: null,
        results,
    };
    const fetch = context.mock.method(
        globalThis,
        'fetch',
        async (url: URL, init: RequestInit) => {
            assert.equal(url.pathname, '/api/directories/search');
            assert.deepEqual(url.searchParams.getAll('category'), [
                'plants',
                'sorts',
            ]);
            assert.deepEqual(url.searchParams.getAll('entityType'), ['plant']);
            assert.equal(url.searchParams.get('q'), 'rajčica');
            assert.equal(url.searchParams.get('limit'), '1');
            assert.equal(url.searchParams.get('cursor'), 'page-two');
            assert.equal(url.searchParams.has('draft'), false);
            assert.deepEqual(init.headers, { Accept: 'application/json' });
            assert.equal(init.redirect, 'error');
            assert.ok(init.signal);
            return Response.json(payload, {
                headers: {
                    'Cache-Control': 'public, max-age=3600',
                    'Set-Cookie': 'upstream=private',
                },
            });
        },
    );

    const query =
        '?q=raj%C4%8Dica&category=plants&category=sorts&entityType=plant&limit=1&cursor=page-two&draft=1';
    const response = await search.GET(
        new Request(`${origin}/api/v1/search${query}`),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Set-Cookie'), null);
    assert.equal(response.headers.get('RateLimit'), null);
    assert.deepEqual(await response.json(), payload);

    const head = await search.HEAD(searchRequest(query, 'HEAD'));
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('Content-Type'), 'application/json');
    assert.equal(await head.text(), '');
    assert.equal(fetch.mock.callCount(), 2);
});

test('directory search reports invalid input before querying or after the upstream rejects it', async (context) => {
    const upstream = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({ error: 'Internal validation format' }, { status: 400 }),
    );
    await assertProblem(
        await search.GET(searchRequest()),
        400,
        'invalid_query',
    );
    assert.equal(upstream.mock.callCount(), 0);
    const problem = await assertProblem(
        await search.GET(searchRequest('?q=raj%C4%8Dica&limit=0')),
        400,
        'invalid_query',
    );
    assert.match(problem.resolution, /limit from 1 to 50/);
    assert.doesNotMatch(JSON.stringify(problem), /Internal validation format/);
    assert.equal(upstream.mock.callCount(), 1);
});

test('directory search preserves Retry-After on upstream rate limits', async (context) => {
    const fetch = context.mock.method(
        globalThis,
        'fetch',
        async () =>
            new Response(null, {
                status: 429,
                headers: { 'Retry-After': '60' },
            }),
    );
    const response = await search.GET(searchRequest('?q=raj%C4%8Dica'));
    assert.equal(response.headers.get('Retry-After'), '60');
    await assertProblem(response, 429, 'rate_limit_exceeded');

    fetch.mock.mockImplementation(
        async () => new Response(null, { status: 429 }),
    );
    const missingDelay = await search.GET(searchRequest('?q=raj%C4%8Dica'));
    assert.equal(missingDelay.headers.get('Retry-After'), '60');
    await assertProblem(missingDelay, 429, 'rate_limit_exceeded');
});

test('directory search enforces the shared quota for GET and HEAD and resets it by window', async (context) => {
    const now = new Date('2026-12-07T18:10:18Z');
    context.mock.timers.enable({ apis: ['Date'], now });
    const counters = new Map<string, number>();
    const counter = context.mock.method(
        redis,
        'eval',
        async (_script: string, keys: string[], args: number[]) => {
            const [key] = keys;
            assert.ok(key);
            assert.match(
                key,
                /^test:www:directory-search:rate:v1:[a-f0-9]{64}:\d+$/,
            );
            assert.deepEqual(args, [61]);
            const count =
                (counters.get(key) ?? searchRateLimitRequests - 1) + 1;
            counters.set(key, count);
            return count;
        },
    );
    const fetch = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({ items: [] }),
    );

    const clientRequest = (method: string, address = '192.0.2.1') =>
        new Request(`${origin}/api/v1/search?q=raj%C4%8Dica`, {
            method,
            headers: {
                'x-vercel-forwarded-for': address,
                'x-forwarded-for': '203.0.113.7',
            },
        });
    const first = await search.GET(clientRequest('GET'));
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('RateLimit-Policy'), searchRateLimitPolicy);
    assert.equal(first.headers.get('RateLimit'), 'directory-search;a=0;w=42');
    assert.equal(first.headers.get('Retry-After'), null);

    const limited = await search.HEAD(clientRequest('HEAD'));
    assert.equal(limited.status, 429);
    assert.equal(
        limited.headers.get('RateLimit-Policy'),
        searchRateLimitPolicy,
    );
    assert.equal(limited.headers.get('RateLimit'), 'directory-search;a=0;w=42');
    assert.equal(limited.headers.get('Retry-After'), '42');
    assert.equal(await limited.text(), '');
    assert.equal(fetch.mock.callCount(), 1);

    const differentClient = await search.GET(clientRequest('GET', '192.0.2.2'));
    assert.equal(differentClient.status, 200);

    context.mock.timers.tick(42_000);
    assert.equal((await search.GET(clientRequest('GET'))).status, 200);
    assert.equal(counters.size, 3);

    counter.mock.mockImplementation(async () => {
        throw new Error('Redis unavailable');
    });
    const degraded = await search.GET(clientRequest('GET'));
    assert.equal(degraded.status, 200);
    assert.equal(degraded.headers.get('RateLimit'), null);
    assert.equal(degraded.headers.get('Cache-Control'), 'no-store');
});

test('upstream failures and broken responses produce safe 503 problem details', async (context) => {
    const fetch = context.mock.method(
        globalThis,
        'fetch',
        async () =>
            new Response('<html>Private failure context</html>', {
                status: 500,
            }),
    );
    const request = searchRequest('?q=raj%C4%8Dica');
    const problem = await assertProblem(
        await search.GET(request),
        503,
        'search_unavailable',
    );
    assert.doesNotMatch(JSON.stringify(problem), /Private failure context/);

    fetch.mock.mockImplementation(
        async () =>
            new Response('broken', {
                headers: { 'Content-Type': 'application/json' },
            }),
    );
    await assertProblem(await search.GET(request), 503, 'search_unavailable');

    fetch.mock.mockImplementation(async () => {
        throw new Error('Private connection details');
    });
    await assertProblem(await search.GET(request), 503, 'search_unavailable');
});

test('unknown paths and unsupported methods return problem details', async () => {
    const url = `${origin}/api/v1/missing`;
    await assertProblem(
        missing.GET(new Request(url)),
        404,
        'api_route_not_found',
    );
    await assertProblem(
        missing.POST(new Request(url, { method: 'POST' })),
        404,
        'api_route_not_found',
    );
    const head = missing.HEAD(new Request(url, { method: 'HEAD' }));
    assert.equal(head.status, 404);
    assert.equal(head.headers.get('Content-Type'), 'application/problem+json');
    assert.equal(await head.text(), '');

    for (const route of [discovery, search]) {
        const response = route.POST(searchRequest('', 'POST'));
        assert.equal(response.headers.get('Allow'), 'GET, HEAD, OPTIONS');
        await assertProblem(response, 405, 'method_not_allowed');
        assert.equal(route.OPTIONS().status, 204);
        assert.equal(
            route.OPTIONS().headers.get('Allow'),
            'GET, HEAD, OPTIONS',
        );
    }
});
