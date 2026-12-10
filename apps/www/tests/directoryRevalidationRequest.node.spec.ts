import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';

test('a same-database preview edit refreshes production HTML and an isolated branch leaves it cached', async (t) => {
    const paths: string[] = [];
    let identity = 'preview';
    t.mock.module('next/cache', {
        namedExports: {
            revalidatePath: (path: string) => paths.push(path),
        },
    });
    t.mock.module('@gredice/storage', {
        namedExports: {
            publicPriceEntityTypes: [],
            publicReadDatabaseIdentity: () => identity,
            publishPublicPriceList: () =>
                assert.fail('Unexpected price-list publish'),
        },
    });
    const orig = { ...process.env };
    t.after(() => {
        process.env = orig;
    });
    process.env.VERCEL_ENV = 'preview';
    delete process.env.GREDICE_WWW_REVALIDATE_URL;
    process.env.GREDICE_WWW_REVALIDATE_SECRET = 'fixture';
    const { POST } = await import(
        '../app/api/revalidate/directories/for-database/route'
    );
    const { revalidatePublicDirectoryPagesForEntityType } = await import(
        '../../app/lib/revalidation/publicDirectoryPages'
    );
    let writerDatabase = 'isolated';
    const requests: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (url: string, init: RequestInit) => {
            requests.push(String(url));
            identity = 'production';
            try {
                return await POST(new NextRequest(new Request(url, init)));
            } finally {
                identity = writerDatabase;
            }
        },
    );
    const refresh = async (database: string) => {
        identity = writerDatabase = database;
        await revalidatePublicDirectoryPagesForEntityType(
            'custom-reference',
            'fixture edit',
        );
    };
    await refresh('isolated');
    assert.deepEqual(paths, []);
    process.env.GREDICE_WWW_REVALIDATE_URL = 'https://www.gredice.com';
    await refresh('isolated');
    assert.deepEqual(paths, []);
    await refresh('production');
    assert.deepEqual(paths, ['/']);
    assert.deepEqual(
        requests,
        Array(3).fill(
            'https://www.gredice.com/api/revalidate/directories/for-database',
        ),
    );
    const unauthorized = await POST(
        new NextRequest(requests[0], {
            method: 'POST',
            headers: { 'x-gredice-database': 'production' },
        }),
    );
    assert.equal(unauthorized.status, 401);
    assert.deepEqual(paths, ['/']);
});
