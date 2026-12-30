import { expect, test } from '@playwright/test';

test('rejects malformed paths before rendering or authentication', async ({
    request,
}) => {
    for (const path of [
        '/privatnost%5C',
        '/api/users/current-claims%5c',
        '/api/bad-request',
    ]) {
        const response = await request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(400);
        expect(await response.text()).toBe('Bad Request');
    }
});

test('a backslash in the query preserves the signed-out response', async ({
    request,
}) => {
    const response = await request.get('/api/users/current-claims?search=%5C', {
        maxRedirects: 0,
    });
    expect(response.status()).toBe(401);
});
