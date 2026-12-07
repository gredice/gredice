import assert from 'node:assert/strict';
import test from 'node:test';
import * as discovery from './api/route.ts';
import * as missing from './api/v1/[[...path]]/route.ts';
import * as search from './api/v1/search/route.ts';
import * as openApi from './openapi.json/route.ts';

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
    const entry = await discoveryResponse.json();
    assert.equal(entry.openApiUrl, '/openapi.json');
    assert.equal(entry.searchUrl, '/api/v1/search');

    const document = openApi.GET();
    assert.equal(document.status, 200);
    assert.equal(document.headers.get('Content-Type'), 'application/json');
    const spec = await document.json();
    assert.equal(spec.openapi, '3.1.1');
    assert.equal(spec.info.version, entry.version);
    assert.equal(spec.servers[0].url, origin);
    assert.deepEqual(spec.security, []);
    assert.equal(spec.paths['/api'].get.operationId, 'discoverPublicApi');
    const searchOperation = spec.paths[entry.searchUrl].get;
    assert.equal(searchOperation.operationId, 'searchPublishedDirectory');
    assert.ok(
        searchOperation.parameters.find(
            (parameter: { name: string; required?: boolean }) =>
                parameter.name === 'q' && parameter.required,
        ),
    );
    for (const status of [400, 429, 503]) {
        assert.deepEqual(searchOperation.responses[status].content, {
            'application/problem+json': {
                schema: { $ref: '#/components/schemas/Problem' },
            },
        });
    }
});

test('directory search forwards supported parameters only and returns published results', async (context) => {
    const results = [
        {
            entityType: 'plant',
            title: 'Rajčica',
            href: `${origin}/biljke/rajcica`,
        },
    ];
    const payload = {
        query: 'rajčica',
        limit: 1,
        offset: 0,
        count: 1,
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
            assert.equal(url.searchParams.get('offset'), '0');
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
        '?q=raj%C4%8Dica&category=plants&category=sorts&entityType=plant&limit=1&offset=0&draft=1';
    const response = await search.GET(searchRequest(query));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=3600');
    assert.equal(response.headers.get('Set-Cookie'), null);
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
    context.mock.method(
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
