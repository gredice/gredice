import assert from 'node:assert/strict';
import test from 'node:test';
import { clientAuthenticated, clientPublic } from '../src/api-client';

test('preserves nested paths, request options, and each client mode', async (context) => {
    const calls: { url: URL; init: RequestInit | undefined }[] = [];
    context.mock.method(
        globalThis,
        'fetch',
        async (url: string, init?: RequestInit) => {
            calls.push({ url: new URL(url), init });
            return Response.json(null);
        },
    );

    const pages = clientPublic().api.directories.pages[':slug{.+}'];
    const location = {
        param: { slug: 'vrt/sadnja' },
        query: { draft: '1' },
    };
    const previewInput = {
        ...location,
        header: { 'x-preview-secret': 'test-preview' },
    };
    const expectedPath = '/api/directories/pages/vrt/sadnja?draft=1';
    assert.equal(pages.$path(location), expectedPath);
    assert.equal(pages.$url(location).pathname, expectedPath.split('?')[0]);
    await pages.$get(previewInput, {
        headers: { Authorization: 'Bearer test' },
    });

    const { signal } = new AbortController();
    const device = {
        endpoint: 'https://push.example/device',
        keys: { p256dh: 'public-key', auth: 'auth-key' },
    };
    await clientAuthenticated().api.notifications.devices.$post(
        { json: device },
        {
            headers: async () => ({ Authorization: 'Bearer test' }),
            init: { signal },
        },
    );

    assert.equal(
        calls[0]?.url.pathname + (calls[0]?.url.search ?? ''),
        expectedPath,
    );
    assert.equal(calls[0]?.init?.method, 'GET');
    assert.equal(calls[0]?.init?.credentials, 'same-origin');
    const publicHeaders = new Headers(calls[0]?.init?.headers);
    assert.equal(publicHeaders.get('Authorization'), null);
    assert.equal(publicHeaders.get('x-preview-secret'), 'test-preview');
    assert.equal(calls[1]?.url.pathname, '/api/notifications/devices');
    assert.equal(calls[1]?.init?.method, 'POST');
    assert.equal(calls[1]?.init?.credentials, 'include');
    assert.equal(calls[1]?.init?.signal, signal);
    assert.equal(calls[1]?.init?.body, JSON.stringify(device));
    const privateHeaders = new Headers(calls[1]?.init?.headers);
    assert.equal(privateHeaders.get('Authorization'), 'Bearer test');
    assert.equal(privateHeaders.get('Content-Type'), 'application/json');
});
