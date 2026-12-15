import assert from 'node:assert/strict';
import test from 'node:test';

test('WWW reads only no-store summaries, including during staggered API releases', async (t) => {
    const fallback = t.mock.fn(
        async (ids: number[]) => new Map(ids.map((id) => [id, 5])),
    );
    t.mock.module('@gredice/storage', {
        exports: { getGardenActivePlantCounts: fallback },
    });
    const { getPublicGardenForWww, getPublicGardensForWww } = await import(
        './publicGardenData'
    );
    const requests: URLSearchParams[] = [];
    const first = { id: 71, name: 'Prvi', likeCount: 2, activePlantCount: 4 };
    const target = {
        id: 72,
        name: 'Zeleni vrt',
        likeCount: 3,
        activePlantCount: 1,
        members: [{ displayName: 'Ana' }],
        previewImage: { url: 'day.webp', width: 1200, height: 630 },
    };
    let mode: 'filtered' | 'legacy' | 'hidden' | 'offline' = 'filtered';
    const fetchMock: typeof fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        assert.equal(url.pathname, '/api/gardens/public');
        assert.equal(init?.cache, 'no-store');
        requests.push(url.searchParams);
        if (mode === 'offline') return new Response(null, { status: 503 });
        if (mode === 'hidden')
            return Response.json({ items: [], nextCursor: null });
        if (mode === 'legacy') {
            if (!url.searchParams.has('cursor'))
                return Response.json({ items: [first], nextCursor: 'page2' });
            return Response.json({
                items: [target, { id: 73, likeCount: 2 }],
                nextCursor: null,
            });
        }
        return Response.json({ items: [target], nextCursor: null });
    };
    t.mock.method(globalThis, 'fetch', fetchMock);
    for (const id of ['0', '1x', '-1', '1.2', '2147483648']) {
        await assert.rejects(getPublicGardenForWww(id), /404/);
    }
    assert.equal(requests.length, 0);
    assert.deepEqual(await getPublicGardenForWww('72'), target);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].get('gardenId'), '72');
    mode = 'hidden';
    await assert.rejects(getPublicGardenForWww('72'), /404/);
    assert.equal(fallback.mock.callCount(), 0);
    mode = 'legacy';
    assert.deepEqual(await getPublicGardenForWww('72'), target);
    assert.equal(requests.at(-1)?.get('cursor'), 'page2');
    await assert.rejects(getPublicGardenForWww('75'), /404/);
    assert.equal(fallback.mock.callCount(), 0);
    assert.deepEqual(
        (await getPublicGardensForWww()).items.map(({ id }) => id),
        [72, 73, 71],
    );
    assert.deepEqual(fallback.mock.calls[0].arguments[0], [73]);
    mode = 'offline';
    await assert.rejects(getPublicGardenForWww('72'), /trenutačno/);
});
