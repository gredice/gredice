import { expect, test } from '@playwright/test';
import config from '../vercel.json' with { type: 'json' };

test('Vercel sends malformed Garden paths to a fixed handler', () => {
    const match = (path: string) =>
        config.routes.find(({ src }) => new RegExp(src).test(path));

    for (const path of ['/kestenijada%5C', '/kestenijada\\', '/%5c/prijava']) {
        const route = match(path);
        expect(route?.dest).toBe('/api/bad-request');
        expect(route).not.toHaveProperty('status');
    }
    for (const path of [
        '/',
        '/kestenijada',
        '/kestenijada?search=%5C',
        '/kestenijada%255C',
        '/api/oauth-callback',
        '/assets/models/Grass.glb',
        '/api/gredice/api/auth/current-claims',
    ]) {
        expect(match(path)).toBeUndefined();
    }
});

test('Garden rejects backslashes before rendering', async ({ request }) => {
    // Local Next skips vercel.json. Exercise both the proxy and the rewrite target.
    for (const path of [
        '/kestenijada%5C',
        '/%5c/prijava',
        '/api/bad-request',
    ]) {
        const response = await request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(400);
        expect(response.headers()['content-type']).toContain('text/plain');
        expect(await response.text()).toBe('Bad Request');
    }
});

test('Kestenijada renders with a backslash in the query', async ({
    request,
}) => {
    const response = await request.get('/kestenijada?search=%5C', {
        maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('Otvori vrt');
});

test('a query backslash preserves the OAuth callback origin check', async ({
    request,
}) => {
    const response = await request.post('/api/oauth-callback?state=%5C', {
        headers: { Origin: 'https://other.example' },
        maxRedirects: 0,
    });
    expect(response.status()).toBe(403);
    expect(await response.text()).toBe('Forbidden');
});
