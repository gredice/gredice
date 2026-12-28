import assert from 'node:assert/strict';
import test from 'node:test';
import { Box2, LinearFilter, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { getChunkyPlantDefinition } from './chunkyPlantDefinition';
import { getDeadPlantDefinition } from './deadPlantDefinition';
import {
    buildGeneratedPlantRenderData,
    generatePlantTopology,
} from './generatedPlantRenderData';
import { getGeneratedPlantTemplateSeed } from './generatedPlantTemplates';
import { plantTypes } from './plant-presets';
import { getPlantLeafGeometry } from './plantLeafGeometry';
import { createPlantSpriteAtlas, getPlantSpriteView } from './plantSpriteAtlas';
import {
    bakePlantSprite,
    type PlantSpriteBake,
    type PlantSpriteBatch,
} from './plantSpriteAtlasRaster';
import { createPlantSpriteSelection } from './plantSpriteSelection';

const request = {
    definition: plantTypes.tomato,
    seed: 'tomato-1',
    generation: 12,
    flowerGrowth: 1,
    fruitGrowth: 1,
};
const sample = { ...request, ...getPlantSpriteView(), size: 64, variant: 1 };

test('sprite projections retain transparency and padding across the mature crop catalog', () => {
    for (const definition of Object.values(plantTypes)) {
        const tile = bakePlantSprite({ ...sample, definition });
        assert.ok(tile, definition.key);
        assert.ok(
            Number.isFinite(tile.centerX) && Number.isFinite(tile.centerY),
        );
        assert.ok(tile.extent > 0 && Number.isFinite(tile.extent));
        const { size } = sample;
        assert.equal(tile.pixels.length, size * size * 4);
        let covered = 0;
        for (let i = 0; i < size * size; i++) {
            const alpha = tile.pixels[i * 4 + 3];
            if (!alpha) continue;
            const x = i % size,
                y = Math.floor(i / size);
            assert.ok(
                x >= 2 && x < size - 2 && y >= 2 && y < size - 2,
                definition.key,
            );
            if (alpha >= 102) covered++;
        }
        assert.ok(covered > 0, definition.key);
    }
});

test('every dead crop bakes a sprite without a green pixel', () => {
    for (const source of Object.values(plantTypes)) {
        const definition = getDeadPlantDefinition(
            getChunkyPlantDefinition(source),
        );
        // Flowers are asked for, but a dead plant has dropped them.
        const tile = bakePlantSprite({
            ...sample,
            definition,
            fruitGrowth: 0,
        });
        assert.ok(tile, definition.key);
        let covered = 0;
        for (let i = 0; i < tile.pixels.length; i += 4) {
            const [red = 0, green = 0, , alpha = 0] = tile.pixels.subarray(
                i,
                i + 4,
            );
            if (alpha < 102) continue;
            covered++;
            assert.ok(green <= red, `${definition.key} has a green pixel`);
        }
        assert.ok(covered > 0, definition.key);
    }
});

test('a dead sprite shows the dry leaves the near plant draws', () => {
    // A lettuce is all leaves, so they alone set the middle of its sprite.
    const definition = getDeadPlantDefinition(
        getChunkyPlantDefinition(plantTypes.lettuce),
    );
    const near = buildGeneratedPlantRenderData({
        flowerGrowth: 1,
        fruitGrowth: 1,
        plantDefinition: definition,
        renderDetailedGeometry: true,
        topology: generatePlantTopology({
            generation: 12,
            plantDefinition: definition,
            seed: getGeneratedPlantTemplateSeed({ definition, variant: 0 }),
        }),
    });
    assert.ok(near.leaves.length > 0);
    assert.equal(near.stemSegments.length + near.vegetables.length, 0);

    const leaf = getPlantLeafGeometry(
        definition.leaf.type,
        'full',
        definition.style,
        'dead',
    ).getAttribute('position');
    const bounds = new Box2();
    const point = new Vector3();
    for (const matrix of near.leaves) {
        for (let index = 0; index < leaf.count; index++) {
            point.fromBufferAttribute(leaf, index).applyMatrix4(matrix);
            if (point.y >= 0) {
                bounds.expandByPoint(new Vector2(point.x, point.y));
            }
        }
    }
    const middle = bounds.getCenter(new Vector2());
    const tile = bakePlantSprite({
        ...sample,
        azimuth: 0,
        definition,
        elevation: 0,
        variant: 0,
    });
    assert.ok(tile);
    assert.ok(Math.abs(tile.centerX - middle.x) < 1e-6);
    assert.ok(Math.abs(tile.centerY - middle.y) < 1e-6);
});

test('same template repeats, camera sectors wrap and visible organs affect the projection', () => {
    const tile = bakePlantSprite(sample);
    assert.ok(tile);
    assert.deepEqual(tile, bakePlantSprite(sample));
    assert.deepEqual(
        getPlantSpriteView(0, 0.65),
        getPlantSpriteView(Math.PI * 2 - 0.01, 0.62),
    );
    assert.notDeepEqual(
        getPlantSpriteView(0, 0.65),
        getPlantSpriteView(Math.PI / 2, 0.65),
    );
    assert.notDeepEqual(
        tile.pixels,
        bakePlantSprite({ ...sample, azimuth: 0 })?.pixels,
    );
    assert.notDeepEqual(
        tile.pixels,
        bakePlantSprite({ ...sample, fruitGrowth: 0 })?.pixels,
    );
    assert.notDeepEqual(
        tile.pixels,
        bakePlantSprite({ ...sample, variant: 2 })?.pixels,
    );
    const seedling = bakePlantSprite({ ...sample, generation: 2 });
    assert.ok(seedling && seedling.extent < tile.extent);
    const side = bakePlantSprite({ ...sample, elevation: 0 });
    assert.ok(side && side.centerY > 0 && side.centerY <= side.extent / 2);
});

function workerHarness() {
    const pending: {
        requests: PlantSpriteBake[];
        receive: (batch: PlantSpriteBatch) => void;
        fail: () => void;
    }[] = [];
    const atlas = createPlantSpriteAtlas((receive, fail) => ({
        bake(requests) {
            pending.push({ requests, receive, fail });
        },
        dispose() {},
    }));
    function complete() {
        const batch = pending.shift();
        assert.ok(batch);
        batch.receive({
            durationMs: 4,
            tiles: batch.requests.map(({ size }, index) => ({
                centerX: 0,
                centerY: 0.4,
                extent: 1,
                pixels: new Uint8Array(size * size * 4).fill(index + 1),
            })),
        });
        return batch.requests;
    }
    return { atlas, pending, complete };
}

test('leases share four templates, coalesce notifications and upload one batch per sheet update', async () => {
    const { atlas, complete, pending } = workerHarness();
    let updates = 0;
    const notify = () => {
        updates++;
    };
    const leases = Array.from({ length: 40 }, (_, index) =>
        atlas.acquire({ ...request, seed: `plant${index}` }, notify),
    );
    const hidden = atlas.acquire(
        { ...request, showProduce: false, showFlowers: false },
        notify,
    );
    const supported = atlas.acquire(
        { ...request, definition: { ...request.definition } },
        notify,
    );
    assert.equal(pending.length, 0);
    assert.equal(hidden.tile, null);
    assert.equal(atlas.getStats().queued, 6);
    await Promise.resolve();
    const version = atlas.texture.version;
    const specs = complete();
    assert.equal(specs.length, 6);
    assert.ok(specs.some((spec) => !spec.flowerGrowth && !spec.fruitGrowth));
    assert.equal(updates, 1);
    assert.equal(atlas.getStats().ready, 6);
    assert.equal(new Set(leases.map((l) => l.tile)).size, 4);
    assert.equal(atlas.texture.version, version + 1);
    assert.equal(atlas.texture.colorSpace, SRGBColorSpace);
    assert.equal(atlas.texture.minFilter, LinearFilter);
    assert.equal(atlas.texture.generateMipmaps, false);
    const tile = supported.tile;
    assert.ok(tile);
    const { width, data } = atlas.texture.image;
    assert.ok(data);
    const index =
        Math.round(tile.u * width) + Math.round(tile.v * width) * width;
    assert.equal(data[index * 4], 6);
    leases.forEach((l) => {
        l.release();
    });
    assert.equal(atlas.getStats().active, 2);
    atlas.dispose();
});

test('atlas remains bounded and reuses only unpinned slots, including during an old bake', async () => {
    const { atlas, pending, complete } = workerHarness();
    const { capacity } = atlas.getStats();
    const leases = Array.from({ length: capacity }, () =>
        atlas.acquire(
            { ...request, definition: { ...request.definition } },
            () => {},
        ),
    );
    await Promise.resolve();
    assert.equal(pending.length, 1);
    assert.ok(pending[0].requests.length < capacity);
    const overflow = atlas.acquire(request, () => {});
    assert.equal(overflow.tile, null);
    assert.equal(atlas.getStats().active, capacity);
    leases[0].release();
    const replacement = atlas.acquire(request, () => {});
    const currentTile = () => replacement.tile;
    complete();
    assert.equal(currentTile(), null);
    assert.equal(leases[0].tile, null);
    assert.ok(leases[1].tile);
    while (pending.length) complete();
    assert.equal(atlas.getStats().ready, capacity);
    assert.equal(atlas.getStats().queued, 0);
    assert.equal(currentTile()?.u, 0);
    assert.equal(currentTile()?.v, 0);
    atlas.dispose();
});

test('queued work is cancellable and stale worker responses cannot overwrite a remounted scene', async () => {
    const { atlas, pending, complete } = workerHarness();
    const stale = () => assert.fail('stale callback');
    atlas.acquire(request, stale).release();
    await Promise.resolve();
    assert.equal(pending.length, 0);
    const old = atlas.acquire(request, stale);
    await Promise.resolve();
    const texture = atlas.texture;
    atlas.dispose();
    const current = atlas.acquire(request, () => {});
    await Promise.resolve();
    complete();
    assert.equal(old.tile, null);
    assert.equal(current.tile, null);
    complete();
    assert.ok(current.tile);
    assert.equal(atlas.texture, texture);
    atlas.dispose();
});

test('finished sprites stay while Next.js hides the page', async () => {
    const { atlas, complete, pending } = workerHarness();
    const lease = atlas.acquire(request, () => {});
    await Promise.resolve();
    complete();
    const { tile } = lease;
    assert.ok(tile);

    lease.release();
    atlas.dispose();
    const returned = atlas.acquire(request, () => {});
    await Promise.resolve();
    assert.equal(returned.tile, tile);
    assert.equal(pending.length, 0);
    const { data, width } = atlas.texture.image;
    const index =
        Math.round(tile.u * width) + Math.round(tile.v * width) * width;
    assert.equal(data?.[index * 4], 1);
    atlas.dispose();
});

test('unsupported or failed workers leave the billboard fallback active', async () => {
    const unavailable = createPlantSpriteAtlas(() => {
        throw new Error('unsupported');
    });
    const { atlas, pending } = workerHarness();
    for (const instance of [atlas, unavailable]) {
        const lease = instance.acquire(request, () =>
            assert.fail('unexpected ready sprite'),
        );
        await Promise.resolve();
        pending.shift()?.fail();
        assert.equal(lease.tile, null);
        assert.equal(instance.getStats().failed, 1);
        assert.equal(instance.getStats().queued, 0);
        instance.dispose();
    }
});

test('rotations borrow only the nearest matching crop and growth, then replace it in place', async () => {
    const { atlas, complete, pending } = workerHarness();
    const update = () => {};
    const front = atlas.acquire({ ...request, azimuth: 0 }, update);
    const back = atlas.acquire({ ...request, azimuth: Math.PI }, update);
    await Promise.resolve();
    complete();
    const rotating = atlas.acquire(
        { ...request, azimuth: Math.PI / 4 },
        update,
    );
    const younger = atlas.acquire(
        { ...request, azimuth: Math.PI / 4, generation: 4 },
        update,
    );
    const different = atlas.acquire(
        { ...request, azimuth: Math.PI / 4, definition: plantTypes.carrot },
        update,
    );
    assert.ok(rotating.tile && front.tile && back.tile);
    assert.notEqual(rotating.tile.u, front.tile.u);
    const { width, data } = atlas.texture.image;
    assert.ok(data);
    const offset = Math.round(rotating.tile.u * width) * 4;
    assert.equal(data[offset], 1);
    assert.equal(younger.tile, null);
    assert.equal(different.tile, null);
    assert.equal(atlas.getStats().stale, 1);
    await Promise.resolve();
    complete();
    assert.equal(atlas.getStats().stale, 0);
    const side = atlas.acquire({ ...request, azimuth: -Math.PI / 2 }, update);
    await Promise.resolve();
    pending.shift()?.fail();
    assert.ok(side.tile);
    assert.equal(atlas.getStats().stale, 1);
    side.release();
    assert.equal(side.tile, null);
    assert.equal(atlas.getStats().stale, 0);
    atlas.dispose();
});

test('rotating at capacity keeps the prior projection while freeing space for all fresh views', async () => {
    const { atlas, pending, complete } = workerHarness();
    const { capacity } = atlas.getStats();
    const requests = Array.from({ length: capacity }, () => ({
        ...request,
        definition: { ...request.definition },
    }));
    const first = requests.map((input) => atlas.acquire(input, () => {}));
    await Promise.resolve();
    while (pending.length) complete();
    for (const lease of first) lease.release();
    const next = requests.map((input) =>
        atlas.acquire({ ...input, azimuth: 0 }, () => {}),
    );
    assert.ok(next.every((lease) => lease.tile));
    assert.equal(atlas.getStats().stale, capacity);
    await Promise.resolve();
    while (pending.length) complete();
    assert.ok(next.every((lease) => lease.tile));
    assert.equal(atlas.getStats().stale, 0);
    assert.equal(atlas.getStats().ready, capacity);
    atlas.dispose();
});

test('3D promotions retain available sprites without requesting new bakes', async () => {
    const { atlas, complete, pending } = workerHarness();
    const noop = () => {};
    const initial = atlas.acquire(request, noop);
    await Promise.resolve();
    complete();
    const tile = initial.tile;
    assert.ok(tile);
    initial.release();
    const retained = atlas.acquire(request, noop, true);
    assert.equal(retained.tile, tile);
    const missing = atlas.acquire({ ...request, generation: 4 }, noop, true);
    assert.equal(missing.tile, null);
    await Promise.resolve();
    assert.equal(pending.length, 0);
    assert.equal(atlas.getStats().active, 1);
    retained.release();
    missing.release();
    atlas.dispose();
});

test('panning a warm sprite batch retains overlapping pins and needs no follow-up commit', async () => {
    const { atlas, complete, pending } = workerHarness();
    const left = { request };
    const middle = { request: { ...request, generation: 4 } };
    const right = { request: { ...request, generation: 6 } };
    const view = getPlantSpriteView();
    let refreshes = 0;
    let acquisitions = 0;
    const selection = createPlantSpriteSelection(
        {
            peek: atlas.peek,
            acquire(...args) {
                acquisitions++;
                return atlas.acquire(...args);
            },
        },
        false,
        () => refreshes++,
    );
    const first = [left, middle];
    const warm = atlas.acquire(right.request, () => {});
    const cold = selection.preview(first);
    assert.deepEqual(cold, [null, null]);
    assert.equal(atlas.getStats().active, 1);
    selection.commit(first, cold, view);
    assert.equal(refreshes, 0);
    await Promise.resolve();
    complete();
    assert.equal(refreshes, 1);
    const rightTile = warm.tile;
    warm.release();
    const [leftTile, middleTile] = selection.preview(first);
    assert.ok(leftTile && middleTile && rightTile);
    assert.notEqual(leftTile, middleTile);
    const next = [middle, right];
    const displayed = selection.preview(next);
    assert.deepEqual(displayed, [middleTile, rightTile]);
    selection.commit(next, displayed, view);
    assert.equal(acquisitions, 3);
    const reversed = [right, middle];
    selection.commit(reversed, selection.preview(reversed), view);
    assert.deepEqual(selection.preview(reversed), [rightTile, middleTile]);
    assert.equal(acquisitions, 3);
    assert.equal(refreshes, 1);
    assert.equal(atlas.getStats().active, 2);
    assert.equal(pending.length, 0);
    selection.dispose();
    assert.equal(atlas.getStats().active, 0);
    atlas.dispose();
});

test('sprite view changes retain the old silhouette until ready and release all listeners on unmount', async () => {
    const { atlas, complete, pending } = workerHarness();
    let refreshes = 0;
    const selection = createPlantSpriteSelection(
        atlas,
        false,
        () => refreshes++,
    );
    const crops = [{ request }];
    const view = getPlantSpriteView();
    selection.commit(crops, selection.preview(crops), view);
    await Promise.resolve();
    complete();
    const [initial] = selection.preview(crops);
    assert.ok(initial);
    selection.rotate(view);
    assert.equal(refreshes, 1);
    const turned = getPlantSpriteView(0);
    selection.rotate(turned);
    assert.equal(refreshes, 2);
    const [fallback] = selection.preview(crops);
    assert.ok(fallback);
    assert.equal(fallback, atlas.peek({ ...request, ...turned }));
    assert.equal(atlas.getStats().stale, 1);
    await Promise.resolve();
    complete();
    assert.equal(refreshes, 3);
    assert.notEqual(selection.preview(crops)[0], fallback);
    selection.rotate(getPlantSpriteView(Math.PI));
    await Promise.resolve();
    assert.equal(pending.length, 1);
    selection.dispose();
    complete();
    assert.equal(refreshes, 4);
    assert.equal(atlas.getStats().active, 0);
    atlas.dispose();
});

test('an evicted preview is corrected in layout without scheduling a bake for cached-only detail', async () => {
    const { atlas, complete, pending } = workerHarness();
    const warm = atlas.acquire(request, () => {});
    await Promise.resolve();
    complete();
    const tile = warm.tile;
    assert.ok(tile);
    warm.release();
    let refreshes = 0;
    const selection = createPlantSpriteSelection(
        atlas,
        true,
        () => refreshes++,
    );
    const crops = [{ request }];
    const before = atlas.getStats();
    const displayed = selection.preview(crops);
    assert.equal(displayed[0], tile);
    assert.deepEqual(atlas.getStats(), before);
    // A competing commit may repurpose the slot between render and layout.
    const pins = Array.from({ length: before.capacity }, () =>
        atlas.acquire(
            { ...request, definition: { ...request.definition } },
            () => {},
        ),
    );
    assert.equal(atlas.peek(request), null);
    selection.commit(crops, displayed, getPlantSpriteView());
    assert.equal(refreshes, 1);
    assert.deepEqual(selection.preview(crops), [null]);
    for (const pin of pins) pin.release();
    selection.commit(crops, [null], getPlantSpriteView());
    await Promise.resolve();
    assert.equal(refreshes, 1);
    assert.equal(pending.length, 0);
    assert.equal(atlas.getStats().active, 0);
    selection.dispose();
    atlas.dispose();
});
