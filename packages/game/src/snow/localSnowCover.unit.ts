import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    type LocalSnowCoverArea,
    LocalSnowCoverField,
    localSnowCoverCaps,
    localSnowCoverChunkKeys,
    localSnowCoverReaches,
    localSnowCoverShaderPars,
    localSnowCoverStyle,
    resolveLocalSnowCover,
} from './localSnowCover';

function area(
    key: string,
    x: number,
    z: number,
    width = 1,
    depth = 1,
): LocalSnowCoverArea {
    return { key, x, z, halfWidth: width / 2, halfDepth: depth / 2 };
}

/** The field's areas as the shaders see them. */
function drawn(field: LocalSnowCoverField) {
    const { uniforms } = field;
    return Array.from(
        { length: uniforms.uGrediceLocalSnowAreaCount.value },
        (_, index) => ({
            rect: Array.from(
                uniforms.uGrediceLocalSnowAreas.value.slice(
                    index * 4,
                    index * 4 + 4,
                ),
            ).map((value) => Math.round(value * 1000) / 1000),
            amount:
                Math.round(
                    (uniforms.uGrediceLocalSnowAmounts.value[index] ?? 0) *
                        1000,
                ) / 1000,
        }),
    );
}

function settle(field: LocalSnowCoverField) {
    for (let frame = 0; frame < 600 && field.isSettling(); frame += 1) {
        field.advance(1 / 30);
    }
    assert.equal(field.isSettling(), false);
}

describe('local snow cover', () => {
    it('is full over the area, thins over a tile and fades out by three', () => {
        const tile = area('magic', 0, 0);
        const cover = (x: number, z: number) =>
            Math.round(resolveLocalSnowCover(tile, x, z) * 1000) / 1000;
        assert.equal(cover(0, 0), 1);
        assert.equal(cover(0.5, -0.5), 1);
        // Half a tile out the snow has lost about half its depth; a tile
        // out it is a dusting that is just opaque on a path.
        assert.equal(cover(1, 0), 0.56);
        assert.equal(cover(1.5, 0), localSnowCoverStyle.dustingAmount);
        // The dusting then fades evenly: half of it two tiles out.
        assert.equal(cover(2.5, 0), 0.06);
        assert.equal(cover(3, 0), 0.03);
        assert.equal(cover(0, 0.5 + localSnowCoverStyle.fadeTiles), 0);
        assert.equal(cover(9, 9), 0);
        // Never a step: neighbouring points are always close.
        let previous = cover(0, 0);
        for (let x = 0; x <= 4; x += 0.05) {
            const next = resolveLocalSnowCover(tile, x, 0);
            assert.ok(Math.abs(next - previous) < 0.06, `step at ${x}`);
            assert.ok(next <= previous + 1e-9, `rise at ${x}`);
            previous = next;
        }
    });

    it('fades by the distance to the area, with round corners', () => {
        const patch = area('magic', 1, 0.5, 3, 2);
        // Anywhere in the patch is full, whatever its shape.
        assert.equal(resolveLocalSnowCover(patch, -0.5, -0.5), 1);
        assert.equal(resolveLocalSnowCover(patch, 2.5, 1.5), 1);
        // One tile out along an edge and one tile out from a corner.
        const edge = resolveLocalSnowCover(patch, 3.5, 0.5);
        const corner = resolveLocalSnowCover(
            patch,
            2.5 + Math.SQRT1_2,
            1.5 + Math.SQRT1_2,
        );
        assert.ok(Math.abs(edge - corner) < 1e-9);
        // Diagonally one tile each way is further than one tile.
        assert.ok(resolveLocalSnowCover(patch, 3.5, 2.5) < edge);
    });

    it('reaches a surface within the fade and its own size', () => {
        const rects = [area('magic', 0, 0)];
        assert.equal(localSnowCoverReaches(rects, 0, 0), true);
        assert.equal(localSnowCoverReaches(rects, 4, 0), true);
        assert.equal(localSnowCoverReaches(rects, 4.5, 0), false);
        assert.equal(localSnowCoverReaches(rects, 20, 20), false);
        assert.equal(localSnowCoverReaches([], 0, 0), false);
    });

    it('names the chunks it reaches, so only their ground keeps its tiles', () => {
        const chunk = (key: string, ...xs: number[]) => ({
            key,
            instances: xs.map((x) => ({
                position: [x, 0, 0] as const,
            })),
        });
        const chunks = [
            chunk('0:0', 0, 1, 2),
            // One block within reach is enough.
            chunk('1:0', 8, 4),
            chunk('2:0', 16, 17),
        ];
        assert.deepEqual(
            localSnowCoverChunkKeys([area('magic', 0, 0)], chunks),
            ['0:0', '1:0'],
        );
        assert.deepEqual(localSnowCoverChunkKeys([], chunks), []);
        // The nearest block it leaves out (centred 4.5 away) lies wholly past
        // the fade, so a merged chunk takes no local cover at all.
        assert.equal(
            localSnowCoverReaches([area('magic', 0, 0)], 4.5, 0),
            false,
        );
        for (const z of [-0.5, 0, 0.5]) {
            assert.equal(resolveLocalSnowCover(area('magic', 0, 0), 4, z), 0);
        }
    });

    it('caps what stands in the area or anywhere in its fade', () => {
        const rects = [area('magic', 0, 0)];
        assert.equal(localSnowCoverCaps(rects, 0, 0), true);
        assert.equal(localSnowCoverCaps(rects, 1, 0), true);
        // In the fade a prop still wears a dusting on its top.
        assert.equal(localSnowCoverCaps(rects, 2, 0), true);
        assert.equal(localSnowCoverCaps(rects, 3, 0), true);
        // Past the fade, and half a tile for the plant's own size.
        assert.equal(localSnowCoverCaps(rects, 4, 0), false);
        assert.equal(localSnowCoverCaps([], 0, 0), false);
    });

    it('gives the shaders the same shape and capacity', () => {
        const {
            capacity,
            dustingAmount,
            fadeTiles,
            meltingCapacity,
            thinTiles,
        } = localSnowCoverStyle;
        // Room for every live area and for the ones melting away.
        assert.match(
            localSnowCoverShaderPars,
            new RegExp(
                `#define GREDICE_LOCAL_SNOW_AREAS ${capacity + meltingCapacity}\\b`,
            ),
        );
        const uniforms = new LocalSnowCoverField().uniforms;
        assert.equal(
            uniforms.uGrediceLocalSnowAreas.value.length,
            (capacity + meltingCapacity) * 4,
        );
        assert.equal(
            uniforms.uGrediceLocalSnowAmounts.value.length,
            capacity + meltingCapacity,
        );
        assert.match(
            localSnowCoverShaderPars,
            /length\(max\(abs\(worldXZ - area\.xy\) - area\.zw, 0\.0\)\)/,
        );
        assert.match(
            localSnowCoverShaderPars,
            new RegExp(
                `outside < ${thinTiles.toFixed(1)}\\s*\\? mix\\(\\s*1\\.0,\\s*${dustingAmount},\\s*outside / ${thinTiles.toFixed(1)}\\s*\\)`,
            ),
        );
        assert.match(
            localSnowCoverShaderPars,
            new RegExp(
                `: ${dustingAmount} \\* clamp\\(\\s*1\\.0 -\\s*\\(outside - ${thinTiles.toFixed(1)}\\) /\\s*${(fadeTiles - thinTiles).toFixed(1)},`,
            ),
        );
    });
});

describe('local snow cover field', () => {
    it('grows a new area from nothing and settles at full cover', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        assert.deepEqual(drawn(field), []);
        assert.equal(field.getReach().length, 0);

        field.setAreas(owner, [area('magic', 2, 3)]);
        assert.deepEqual(drawn(field), [{ rect: [2, 3, 0.5, 0.5], amount: 0 }]);
        assert.equal(field.isSettling(), true);
        // Its snow may mount at once; the cover itself eases in.
        assert.equal(localSnowCoverReaches(field.getReach(), 2, 3), true);

        field.advance(1 / 30);
        const [first] = drawn(field);
        assert.ok(first && first.amount > 0 && first.amount < 0.2);

        settle(field);
        assert.deepEqual(drawn(field), [{ rect: [2, 3, 0.5, 0.5], amount: 1 }]);
    });

    it('melts a removed area away before it lets go of it', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('magic', 0, 0)]);
        settle(field);

        field.setAreas(owner, []);
        assert.equal(field.isSettling(), true);
        assert.deepEqual(drawn(field), [{ rect: [0, 0, 0.5, 0.5], amount: 1 }]);
        field.advance(1 / 30);
        const [melting] = drawn(field);
        assert.ok(melting && melting.amount < 1 && melting.amount > 0.8);
        // Its snow stays mounted while it melts.
        assert.equal(localSnowCoverReaches(field.getReach(), 0, 0), true);

        settle(field);
        assert.deepEqual(drawn(field), []);
        assert.equal(field.getReach().length, 0);
    });

    it('glides to a changed rectangle and keeps its cover', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('magic', 0, 0)]);
        settle(field);

        // The patch grew by two tiles to one side.
        field.setAreas(owner, [area('magic', 1, 0, 3, 1)]);
        assert.equal(field.isSettling(), true);
        // Snow mounts over where the area is and where it is going.
        assert.equal(localSnowCoverReaches(field.getReach(), 6, 0), true);
        assert.equal(localSnowCoverReaches(field.getReach(), -4, 0), true);

        field.advance(1 / 30);
        const [gliding] = drawn(field);
        assert.equal(gliding?.amount, 1);
        const [x, , halfWidth] = gliding?.rect ?? [];
        assert.ok(x !== undefined && x > 0 && x < 1);
        assert.ok(
            halfWidth !== undefined && halfWidth > 0.5 && halfWidth < 1.5,
        );

        settle(field);
        assert.deepEqual(drawn(field), [{ rect: [1, 0, 1.5, 0.5], amount: 1 }]);
        // Arrived: the reach is the new rectangle alone.
        assert.equal(localSnowCoverReaches(field.getReach(), 6, 0), true);
        assert.equal(localSnowCoverReaches(field.getReach(), -4.5, 0), false);
    });

    it('melts where it was and grows afresh when it moves far away', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('magic', 0, 0)]);
        settle(field);

        field.setAreas(owner, [area('magic', 20, 0)]);
        assert.deepEqual(drawn(field), [
            { rect: [20, 0, 0.5, 0.5], amount: 0 },
            { rect: [0, 0, 0.5, 0.5], amount: 1 },
        ]);
        settle(field);
        assert.deepEqual(drawn(field), [
            { rect: [20, 0, 0.5, 0.5], amount: 1 },
        ]);
    });

    it('takes an area back that had not melted yet', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('magic', 0, 0)]);
        settle(field);
        field.setAreas(owner, []);
        field.advance(1 / 30);
        field.setAreas(owner, [area('magic', 0, 0)]);
        const [back] = drawn(field);
        assert.equal(drawn(field).length, 1);
        assert.ok(back && back.amount > 0.8 && back.amount < 1);
        settle(field);
        assert.deepEqual(drawn(field), [{ rect: [0, 0, 0.5, 0.5], amount: 1 }]);
    });

    it('adds up the areas of its owners and withdraws them one by one', () => {
        const field = new LocalSnowCoverField();
        const first = {};
        const second = {};
        field.setAreas(first, [area('a', 0, 0)]);
        field.setAreas(second, [area('b', 30, 0)]);
        settle(field);
        assert.deepEqual(
            drawn(field).map(({ rect }) => rect[0]),
            [0, 30],
        );
        field.setAreas(first, []);
        settle(field);
        assert.deepEqual(
            drawn(field).map(({ rect }) => rect[0]),
            [30],
        );
    });

    it('keeps the areas that are asked for when the field is full', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        const { capacity, meltingCapacity } = localSnowCoverStyle;
        const many = Array.from({ length: capacity + 2 }, (_, index) =>
            area(`area-${index}`, index * 30, 0),
        );
        field.setAreas(owner, many.slice(0, capacity));
        settle(field);
        assert.equal(field.droppedAreaCount, 0);

        // One area moves far away: it melts where it was while the field is
        // full, in the room kept for that, and never pops.
        field.setAreas(owner, [
            ...many.slice(0, capacity - 1),
            { ...area(`area-${capacity - 1}`, 0, 90) },
        ]);
        assert.equal(drawn(field).length, capacity + 1);
        assert.deepEqual(drawn(field).at(-1), {
            rect: [(capacity - 1) * 30, 0, 0.5, 0.5],
            amount: 1,
        });
        settle(field);
        assert.equal(drawn(field).length, capacity);

        // Every area moves far away: all the new ones stay, and as many of
        // the old ones melt as there is room for.
        field.setAreas(
            owner,
            many.slice(0, capacity).map((item) => ({ ...item, z: 60 })),
        );
        assert.equal(drawn(field).length, capacity + meltingCapacity);
        assert.ok(
            drawn(field)
                .slice(0, capacity)
                .every(({ rect }) => rect[1] === 60),
        );
        settle(field);

        field.setAreas(
            owner,
            many.map((item) => ({ ...item, z: 60 })),
        );
        assert.equal(drawn(field).length, capacity);
        assert.equal(field.droppedAreaCount, 2);
    });

    it('keeps the cover of a patch whose key changes', () => {
        // Another magic block became the first of its patch: the same
        // snow, under a new name. It must not melt and regrow.
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('first', 1, 0, 3, 1)]);
        settle(field);

        field.setAreas(owner, [area('second', 1, 0, 3, 1)]);
        assert.deepEqual(drawn(field), [{ rect: [1, 0, 1.5, 0.5], amount: 1 }]);
        assert.equal(field.isSettling(), false);

        // The new name may come with a changed patch: it glides there.
        field.setAreas(owner, [area('third', 1.5, 0, 4, 1)]);
        assert.equal(drawn(field).length, 1);
        assert.equal(drawn(field)[0]?.amount, 1);
        settle(field);
        assert.deepEqual(drawn(field), [{ rect: [1.5, 0, 2, 0.5], amount: 1 }]);
    });

    it('is at once what another garden asks for', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        field.setAreas(owner, [area('magic', 0, 0)]);
        settle(field);

        // Another garden, with its patch elsewhere: no melting on it.
        field.setAreas(owner, [area('other', 40, 5, 2, 2)], {
            immediate: true,
        });
        assert.deepEqual(drawn(field), [{ rect: [40, 5, 1, 1], amount: 1 }]);
        assert.equal(field.isSettling(), false);
        assert.equal(localSnowCoverReaches(field.getReach(), 0, 0), false);

        // And a garden with no magic snow block at all.
        field.setAreas(owner, [], { immediate: true });
        assert.deepEqual(drawn(field), []);
        assert.equal(field.getReach().length, 0);
        assert.equal(field.isSettling(), false);
    });

    it('tells what lies at a point, as the shaders work it out', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        assert.equal(field.resolveCover(0, 0), 0);
        const before = field.getVersion();
        field.setAreas(owner, [area('magic', 0, 0)]);
        assert.ok(field.getVersion() > before);
        assert.equal(field.resolveCover(0, 0), 0);
        field.advance(1 / 30);
        const growing = field.resolveCover(0, 0);
        assert.ok(growing > 0 && growing < 0.2);
        settle(field);
        assert.equal(field.resolveCover(0, 0), 1);
        assert.equal(
            Math.round(field.resolveCover(1.5, 0) * 1000) / 1000,
            localSnowCoverStyle.dustingAmount,
        );
        assert.equal(field.resolveCover(9, 9), 0);
        // Settled: nothing changes, so nothing needs working out again.
        const settledVersion = field.getVersion();
        field.advance(1 / 30);
        assert.equal(field.getVersion(), settledVersion);
    });

    it('tells its listeners only when the reach changes', () => {
        const field = new LocalSnowCoverField();
        const owner = {};
        let changes = 0;
        const unsubscribe = field.subscribe(() => {
            changes += 1;
        });
        field.setAreas(owner, [area('magic', 0, 0)]);
        assert.equal(changes, 1);
        const reach = field.getReach();
        settle(field);
        // Growing in place changes the cover, never where it reaches.
        assert.equal(changes, 1);
        assert.equal(field.getReach(), reach);

        field.setAreas(owner, []);
        assert.equal(changes, 1);
        settle(field);
        assert.equal(changes, 2);
        unsubscribe();
        field.setAreas(owner, [area('magic', 0, 0)]);
        assert.equal(changes, 2);
    });

    it('does nothing while nothing moves', () => {
        const field = new LocalSnowCoverField();
        assert.equal(field.advance(1 / 30), false);
        field.setAreas({}, [area('magic', 0, 0)]);
        // A frame of no length (the target was just set) moves nothing.
        assert.equal(field.advance(0), true);
        assert.deepEqual(drawn(field), [{ rect: [0, 0, 0.5, 0.5], amount: 0 }]);
    });
});
