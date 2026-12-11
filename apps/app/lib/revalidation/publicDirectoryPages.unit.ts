import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { revalidatePublicDirectoryPagesForEntityType } from './publicDirectoryPages';

test('preview directory edits send the writer database fingerprint once per WWW origin', async (t) => {
    const original = { ...process.env };
    t.after(() => {
        process.env = original;
    });
    process.env = {
        ...original,
        VERCEL_ENV: 'preview',
        NEXT_PUBLIC_VERCEL_ENV: 'preview',
        NODE_ENV: 'production',
        GREDICE_WWW_REVALIDATE_SECRET: 'fixture',
        POSTGRES_URL: 'postgresql://fixture@isolated-pooler.example/gredice',
    };
    delete process.env.GREDICE_WWW_REVALIDATE_URL;
    const origin = 'https://www.gredice.com';
    const path = '/api/revalidate/directories/for-database';
    const identity = createHash('sha256')
        .update('isolated.example:5432/gredice')
        .digest('hex');
    const urls: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (input: URL, init: RequestInit) => {
            const request = new Request(input, init);
            assert.equal(request.method, 'POST');
            assert.equal(request.headers.get('x-revalidate-secret'), 'fixture');
            assert.equal(request.headers.get('x-gredice-database'), identity);
            assert.deepEqual(await request.json(), {
                entityTypes: ['catalog'],
                reason: 'fixture',
            });
            urls.push(request.url);
            return Response.json({ revalidated: true });
        },
    );
    const edit = () =>
        revalidatePublicDirectoryPagesForEntityType(
            'custom-reference',
            'fixture',
        );
    await edit();
    assert.deepEqual(urls.splice(0), [origin + path]);

    process.env.GREDICE_WWW_REVALIDATE_URL = origin;
    await edit();
    assert.deepEqual(urls.splice(0), [origin + path]);

    process.env.GREDICE_WWW_REVALIDATE_URL = 'https://www-preview.example';
    await edit();
    assert.deepEqual(
        urls.sort(),
        [origin + path, 'https://www-preview.example' + path].sort(),
    );
});
