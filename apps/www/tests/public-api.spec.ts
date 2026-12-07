import { expect, test } from '@playwright/test';

test('public API discovery leads to a callable OpenAPI operation', async ({
    request,
}) => {
    const discovery = await request.get('/api');
    expect(discovery.status()).toBe(200);
    expect(discovery.headers()['content-type']).toMatch(/^application\/json\b/);
    expect(discovery.headers().link).toContain('</openapi.json>');
    expect(await discovery.json()).toMatchObject({
        openApiUrl: '/openapi.json',
        searchUrl: '/api/v1/search',
    });

    const spec = await request.get('/openapi.json');
    expect(spec.status()).toBe(200);
    expect(spec.headers()['content-type']).toMatch(/^application\/json\b/);
    expect(await spec.json()).toMatchObject({
        openapi: expect.stringMatching(/^3\.1\./u),
        security: [],
        paths: {
            '/api/v1/search': {
                get: { operationId: expect.any(String) },
            },
        },
    });

    const search = await request.get('/api/v1/search', {
        params: { q: 'rajčica', limit: 1 },
    });
    expect(search.status()).toBe(200);
    expect(search.headers()['content-type']).toMatch(/^application\/json\b/);
    expect(await search.json()).toMatchObject({
        query: 'rajčica',
        limit: 1,
        offset: 0,
        count: 1,
        results: [{ href: 'https://www.gredice.com/biljke/rajcica' }],
    });

    for (const [path, params] of [
        ['/api', {}],
        ['/openapi.json', {}],
        ['/api/v1/search', { q: 'rajčica', limit: 1 }],
    ] as const) {
        const head = await request.head(path, { params });
        expect(head.status()).toBe(200);
        expect(head.headers()['content-type']).toMatch(/^application\/json\b/);
        expect(await head.text()).toBe('');
    }

    const llms = await request.get('/llms.txt');
    expect(llms.status()).toBe(200);
    expect(llms.headers()['content-type']).toMatch(/^text\/plain\b/);
    const llmsBody = await llms.text();
    expect(llmsBody).toContain('https://www.gredice.com/openapi.json');
    for (const path of ['/llms-full.txt', '/.well-known/llms.txt']) {
        const response = await request.get(path);
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toMatch(/^text\/plain\b/);
        expect(await response.text()).toBe(llmsBody);
    }
});

test('public API failures are actionable problem details', async ({
    request,
}) => {
    const cases = [
        { response: await request.get('/api/v1/search'), status: 400 },
        { response: await request.get('/api/v1/missing'), status: 404 },
        { response: await request.post('/api/v1/search'), status: 405 },
    ];
    for (const { response, status } of cases) {
        expect(response.status()).toBe(status);
        expect(response.headers()['content-type']).toMatch(
            /^application\/problem\+json\b/,
        );
        expect(await response.json()).toMatchObject({
            status,
            code: expect.stringMatching(/\S/u),
            detail: expect.stringMatching(/\S/u),
            resolution: expect.stringMatching(/\S/u),
        });
        if (status === 405) {
            expect(response.headers().allow).toMatch(/\bGET\b/u);
        }
    }

    const options = await request.fetch('/api/v1/search', {
        method: 'OPTIONS',
    });
    expect(options.status()).toBe(204);
    expect(options.headers().allow).toBe('GET, HEAD, OPTIONS');
});
