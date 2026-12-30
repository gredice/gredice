import { expect, test } from '@playwright/test';
import config from '../vercel.json' with { type: 'json' };

test('Vercel sends malformed Admin paths to a fixed handler', () => {
    const match = (path: string) =>
        config.routes.find(({ src }) => new RegExp(src).test(path));

    for (const path of [
        '/admin%5C',
        '/admin\\',
        '/admin/users%5c/1',
        '/admin%5C%5C',
    ]) {
        const route = match(path);
        expect(route?.dest).toBe('/api/bad-request');
        expect(route).not.toHaveProperty('status');
    }
    for (const path of [
        '/admin',
        '/admin?search=%5C',
        '/admin/users/1',
        '/admin%255C',
        '/api/login',
        '/unknown',
    ]) {
        expect(match(path)).toBeUndefined();
    }
});

test('Admin rejects backslashes before rendering or requesting login', async ({
    request,
}) => {
    // Local Next skips vercel.json. Exercise both the proxy and the rewrite target.
    for (const path of ['/admin%5C', '/admin/users%5c/1', '/api/bad-request']) {
        const response = await request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(400);
        expect(response.headers()['content-type']).toContain('text/plain');
        expect(await response.text()).toBe('Bad Request');
    }
});

test('a backslash in the query preserves Admin authentication', async ({
    request,
}) => {
    const response = await request.get('/admin?search=%5C', {
        maxRedirects: 0,
    });
    expect(response.status()).toBe(401);
    expect(response.headers()['content-type']).toContain('text/html');
});
