import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';

test('only an authenticated edit to the WWW database invalidates its directory HTML', async (t) => {
    const paths: string[] = [];
    t.mock.module('next/cache', {
        namedExports: { revalidatePath: (path: string) => paths.push(path) },
    });
    t.mock.module('@gredice/storage', {
        namedExports: { publicReadDatabaseIdentity: () => 'production' },
    });
    const original = process.env.GREDICE_WWW_REVALIDATE_SECRET;
    t.after(() => {
        if (original === undefined)
            delete process.env.GREDICE_WWW_REVALIDATE_SECRET;
        else process.env.GREDICE_WWW_REVALIDATE_SECRET = original;
    });
    process.env.GREDICE_WWW_REVALIDATE_SECRET = 'fixture';
    const { POST } = await import(
        '../app/api/revalidate/directories/for-database/route'
    );
    const request = (database: string, secret: string) =>
        new NextRequest(
            'https://www.gredice.com/api/revalidate/directories/for-database',
            {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-gredice-database': database,
                    'x-revalidate-secret': secret,
                },
                body: JSON.stringify({ entityTypes: ['catalog'] }),
            },
        );

    assert.equal(
        (await POST(request('production', 'unauthorized'))).status,
        401,
    );
    const isolated = await POST(request('isolated', 'fixture'));
    assert.equal(isolated.status, 200);
    assert.deepEqual(await isolated.json(), { revalidated: false });
    assert.deepEqual(paths, []);

    const sameDatabase = await POST(request('production', 'fixture'));
    assert.equal(sameDatabase.status, 200);
    assert.equal((await sameDatabase.json()).revalidated, true);
    assert.deepEqual(paths, ['/']);
});
