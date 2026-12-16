import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

const snapshot = {
    id: 42,
    csv: '\uFEFF"Naziv";"Cijena"\r\n"Čili";"2.50"\r\n',
    filename: 'cjenik_42.csv',
};
let published = false;
const lookup = mock.fn(async (id?: number) =>
    published && (id === undefined || id === snapshot.id) ? snapshot : null,
);
mock.module('@gredice/storage', { exports: { getPublishedPriceList: lookup } });

test('only successful historical downloads are immutable', async () => {
    const { GET: latest } = await import('./cjenik.csv/route');
    const { GET } = await import('./preuzimanje/[id]/route');
    const download = (id: string) =>
        GET(new Request('https://example.test/'), {
            params: Promise.resolve({ id }),
        });

    for (const id of [
        '',
        '0',
        '-1',
        '+42',
        '1.2',
        '1e3',
        ' 42',
        '2147483648',
        '9'.repeat(100),
    ]) {
        const response = await download(id);
        assert.equal(response.status, 404);
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    assert.equal(lookup.mock.callCount(), 0);

    const empty = await latest();
    assert.equal(empty.status, 503);
    assert.equal(empty.headers.get('cache-control'), 'no-store');
    const missing = await download('42');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cache-control'), 'no-store');
    assert.equal(missing.headers.has('content-disposition'), false);

    published = true;
    for (const [response, cache] of [
        [await latest(), 'no-store'],
        [await download('42'), 'public, max-age=31536000, immutable'],
    ] as const) {
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), cache);
        assert.equal(
            response.headers.get('content-type'),
            'text/csv; charset=utf-8',
        );
        assert.equal(
            response.headers.get('content-disposition'),
            'attachment; filename="cjenik_42.csv"',
        );
        assert.deepEqual(
            Buffer.from(await response.arrayBuffer()),
            Buffer.from(snapshot.csv),
        );
    }
    assert.equal((await download('2147483647')).status, 404);
    assert.deepEqual(
        lookup.mock.calls.map((call) => call.arguments),
        [[], [42], [], [42], [2147483647]],
    );
});
