import { expect, test } from '@playwright/test';

test('malformed paths and their rewrite target return 400 through Next', async ({
    request,
}) => {
    for (const path of [
        '/api/feedback%5c',
        '/docs/auth%5C',
        '/api/bad-request?test=1',
    ]) {
        const response = await request.get(path, { maxRedirects: 0 });
        expect(response.status(), path).toBe(400);
        expect(await response.text()).toBe('Bad Request');
    }
});

test('a backslash in the query preserves feedback authentication', async ({
    request,
}) => {
    const response = await request.get('/api/feedback?test=%5C', {
        maxRedirects: 0,
    });
    expect(response.status()).toBe(401);
    expect(await response.text()).toBe('Unauthorized');
});
