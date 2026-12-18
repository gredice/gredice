import { expect, test } from '@playwright/test';

test('the malformed path rewrite target returns 400 through Next', async ({
    request,
}) => {
    // Local Next skips vercel.json. apiRouting.node.spec.ts checks the rewrite.
    const response = await request.get('/api/bad-request?test=1', {
        maxRedirects: 0,
    });
    expect(response.status()).toBe(400);
    expect(await response.text()).toBe('Bad Request');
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
