import assert from 'node:assert/strict';
import test from 'node:test';
import { getSeasonState } from '../../scene/seasonState';
import type { Block } from '../../types/Block';
import { getBlockSurfaceDecorations } from './getBlockSurfaceDecorations';
import {
    getGrassFlowerDensity,
    groundDecorationOptions,
} from './groundDecorationConfig';

function round(value: number) {
    return Number(value.toFixed(6));
}

test('positions angled block decorations along the local x slope', () => {
    const block = {
        id: 'angled-grass-test',
        name: 'Block_Grass_Angle',
        rotation: 0,
    } satisfies Block;
    const placements = getBlockSurfaceDecorations({
        block,
        gardenId: 42,
        surface: 'grass',
    });
    const firstPlacement = placements[0];

    assert.ok(firstPlacement);
    assert.ok(
        Math.abs(firstPlacement.position[0] - firstPlacement.position[2]) >
            0.01,
    );

    const expectedY =
        groundDecorationOptions.grass.baseY +
        (firstPlacement.position[0] - 0.5) *
            groundDecorationOptions.grass.angleLiftPerUnit;

    assert.equal(round(firstPlacement.position[1]), round(expectedY));
});

test('positions corner block decorations toward the raised local corner', () => {
    const block = {
        id: 'corner-sand-test',
        name: 'Block_Sand_Corner',
        rotation: 0,
    } satisfies Block;
    const placements = getBlockSurfaceDecorations({
        block,
        gardenId: 42,
        surface: 'sand',
    });
    const firstPlacement = placements[0];

    assert.ok(firstPlacement);

    const expectedY =
        groundDecorationOptions.sand.baseY +
        (Math.min(firstPlacement.position[0], firstPlacement.position[2]) -
            0.5) *
            groundDecorationOptions.sand.angleLiftPerUnit;

    assert.equal(round(firstPlacement.position[1]), round(expectedY));
});

test('positions reverse corner decorations away from the low local corner', () => {
    const block = {
        id: 'reverse-corner-grass-test',
        name: 'Block_Grass_Reverse_Corner',
        rotation: 0,
    } satisfies Block;
    const placements = getBlockSurfaceDecorations({
        block,
        gardenId: 42,
        surface: 'grass',
    });
    const firstPlacement = placements[0];

    assert.ok(firstPlacement);

    const expectedY =
        groundDecorationOptions.grass.baseY +
        (Math.max(firstPlacement.position[0], firstPlacement.position[2]) -
            0.5) *
            groundDecorationOptions.grass.angleLiftPerUnit;

    assert.equal(round(firstPlacement.position[1]), round(expectedY));
});

test('adds larger colored flower clusters to grass decorations', () => {
    const flowerOptions = groundDecorationOptions.grass.flowers;
    const flowerColors = new Set<string>();
    const flowerSprites = new Set<string>();
    let flowerCount = 0;

    assert.ok(flowerOptions);

    for (let index = 0; index < 16; index += 1) {
        const block = {
            id: `flower-grass-test-${index}`,
            name: 'Block_Grass',
            rotation: 0,
        } satisfies Block;
        const placements = getBlockSurfaceDecorations({
            block,
            gardenId: 42,
            surface: 'grass',
        });

        for (const flower of placements) {
            if (flower.kind !== 'flower') {
                continue;
            }

            flowerCount += 1;
            flowerColors.add(flower.color);
            flowerSprites.add(flower.spriteName);
            assert.ok(flower.scale >= flowerOptions.scaleRange[0]);
            assert.ok(flower.scale <= flowerOptions.scaleRange[1]);
        }
    }

    assert.ok(flowerCount > 0);
    assert.ok(flowerColors.size >= 3);
    assert.ok(flowerSprites.size >= 3);
});

test('grass flowers thin out in place and disappear by the start of mid-autumn', () => {
    const grassBlocks = [
        'Block_Grass',
        'Block_Grass_Angle',
        'Block_Grass_Corner',
        'Block_Grass_Reverse_Corner',
    ];
    const blocks = Array.from({ length: 64 }, (_, index) => ({
        id: `seasonal-grass-${index}`,
        name: grassBlocks[index % grassBlocks.length],
        rotation: 0,
    }));
    const placementsAt = (date: Date) => {
        const flowerDensity = getGrassFlowerDensity(getSeasonState(date));
        return blocks.flatMap((block) =>
            getBlockSurfaceDecorations({
                block,
                flowerDensity,
                gardenId: 42,
                surface: 'grass',
            }).map((placement) => ({ blockId: block.id, ...placement })),
        );
    };
    const summer = placementsAt(new Date(2026, 8, 21));
    const autumnStart = placementsAt(new Date(2026, 8, 22));
    const earlyAutumn = placementsAt(new Date(2026, 9, 2));
    const laterAutumn = placementsAt(new Date(2026, 9, 12));
    const midAutumn = placementsAt(new Date(2026, 9, 22));
    const winter = placementsAt(new Date(2026, 11, 21));
    const spring = placementsAt(new Date(2027, 2, 20));

    assert.deepEqual(autumnStart, summer);
    assert.ok(earlyAutumn.length < autumnStart.length);
    assert.ok(laterAutumn.length < earlyAutumn.length);
    assert.ok(midAutumn.length < laterAutumn.length);
    assert.deepEqual(
        midAutumn,
        summer.filter(({ kind }) => kind === 'sprite'),
    );
    assert.deepEqual(winter, midAutumn);
    assert.deepEqual(spring, summer);

    // At each step surviving placements keep their positions and variants.
    for (const [before, after] of [
        [autumnStart, earlyAutumn],
        [earlyAutumn, laterAutumn],
    ]) {
        const survivors = new Set(
            after.map((placement) => JSON.stringify(placement)),
        );
        assert.deepEqual(
            before.filter((placement) =>
                survivors.has(JSON.stringify(placement)),
            ),
            after,
        );
        assert.deepEqual(
            after.filter(({ kind }) => kind === 'sprite'),
            midAutumn,
        );
    }
});

test('does not add flower clusters to sand decorations', () => {
    const block = {
        id: 'flower-sand-test',
        name: 'Block_Sand',
        rotation: 0,
    } satisfies Block;
    const placements = getBlockSurfaceDecorations({
        block,
        gardenId: 42,
        surface: 'sand',
    });

    assert.equal(
        placements.filter((placement) => placement.kind === 'flower').length,
        0,
    );
});

test('uses sparse light-brown cover only for swamp ground', () => {
    const block = {
        id: 'swamp-ground-test',
        name: 'Block_Swamp_Ground_Angle',
        rotation: 0,
    } satisfies Block;
    const placements = getBlockSurfaceDecorations({
        block,
        gardenId: 42,
        surface: 'swamp',
    });

    assert.ok(placements.length > 0);
    assert.ok(
        placements.every(
            (placement) =>
                placement.kind === 'sprite' &&
                placement.spriteName.startsWith('desert__'),
        ),
    );
});

test('meadow preserves seeded flower identities and raises the pollinator landing spots', () => {
    let flowers = 0;
    for (let i = 0; i < 20; i++) {
        const block = { id: `meadow-${i}`, name: 'Block_Grass', rotation: 0 };
        const sparse = getBlockSurfaceDecorations({
            block,
            gardenId: 23,
            surface: 'grass',
        });
        const meadow = getBlockSurfaceDecorations({
            block,
            gardenId: 23,
            surface: 'grass',
            meadow: true,
        });
        assert.equal(meadow.length, sparse.length);
        for (const [index, placement] of sparse.entries()) {
            const current = meadow[index];
            if (placement.kind === 'flower') {
                flowers++;
                const [x, y, z] = placement.position;
                assert.deepEqual(
                    { ...current, position: [x, y, z] },
                    placement,
                );
                assert.equal(current.position[0], x);
                assert.equal(current.position[2], z);
                assert.equal(round(current.position[1] - y), 0.09);
            } else {
                assert.deepEqual(current, placement);
            }
        }
    }
    assert.ok(flowers > 0);
});
