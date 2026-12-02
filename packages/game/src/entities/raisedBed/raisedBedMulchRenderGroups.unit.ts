import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getRaisedBedMulchRenderGroups,
    type RaisedBedMulchRenderPatch,
    resolveRaisedBedMulchPieceDetail,
    resolveRaisedBedMulchPieceOptions,
} from './raisedBedMulchRenderGroups';

type TestInstance = {
    id: string;
};

function patch(
    id: string,
    overrides: Partial<RaisedBedMulchRenderPatch<TestInstance>> = {},
): RaisedBedMulchRenderPatch<TestInstance> {
    return {
        blockName: 'MulchHey',
        instance: { id },
        mask: 3,
        scale: [0.285, 1, 0.27],
        ...overrides,
    };
}

test('groups mulch patches only when material, mask, and scale are compatible', () => {
    const groups = getRaisedBedMulchRenderGroups([
        patch('first'),
        patch('second'),
        patch('different-material', { blockName: 'MulchWood' }),
        patch('different-mask', { mask: 7 }),
        patch('different-scale', { scale: [0.27, 1, 0.285] }),
    ]);

    assert.equal(groups.length, 4);
    assert.deepEqual(
        groups.map((group) => ({
            blockName: group.blockName,
            instanceIds: group.instances.map((instance) => instance.id),
            mask: group.mask,
            scale: group.scale,
        })),
        [
            {
                blockName: 'MulchHey',
                instanceIds: ['first', 'second'],
                mask: 3,
                scale: [0.285, 1, 0.27],
            },
            {
                blockName: 'MulchWood',
                instanceIds: ['different-material'],
                mask: 3,
                scale: [0.285, 1, 0.27],
            },
            {
                blockName: 'MulchHey',
                instanceIds: ['different-mask'],
                mask: 7,
                scale: [0.285, 1, 0.27],
            },
            {
                blockName: 'MulchHey',
                instanceIds: ['different-scale'],
                mask: 3,
                scale: [0.27, 1, 0.285],
            },
        ],
    );
});

test('keeps first-seen group order and instance order deterministic', () => {
    const groups = getRaisedBedMulchRenderGroups([
        patch('wood-first', { blockName: 'MulchWood', mask: 12 }),
        patch('hay-first'),
        patch('wood-second', { blockName: 'MulchWood', mask: 12 }),
        patch('hay-second'),
    ]);

    assert.deepEqual(
        groups.map((group) => ({
            key: group.key,
            ids: group.instances.map((instance) => instance.id),
        })),
        [
            {
                key: 'MulchWood:12:0.285:1:0.27',
                ids: ['wood-first', 'wood-second'],
            },
            {
                key: 'MulchHey:3:0.285:1:0.27',
                ids: ['hay-first', 'hay-second'],
            },
        ],
    );
});

test('a field patch shows larger pieces on its bed, turned by its mask', () => {
    const turns = [3, 7, 12, 255].map((mask) => {
        const options = resolveRaisedBedMulchPieceOptions({
            mask,
            scale: [0.285, 1, 0.27],
        });
        assert.equal(options.pieceScale, 1.5);
        assert.deepEqual(options.pieceRepeat, [1, 1]);
        // Pieces keep inside the edge of an open side, and there are no
        // walls: a joined side leads to the next field.
        assert.equal(options.pieceOverhang, -0.01);
        assert.equal(options.pieceWallInset, undefined);
        assert.ok([0, 1, 2, 3].includes(options.pieceTurns));

        return options.pieceTurns;
    });

    // Neighbouring fields have different masks, so they do not all match.
    assert.ok(new Set(turns).size > 1);
});

test('a whole-bed patch repeats the pieces along the bed and keeps them inside the frame', () => {
    const options = resolveRaisedBedMulchPieceOptions({
        mask: 255,
        scale: [0.78, 1, 1.68],
    });
    assert.deepEqual(
        { ...options, pieceWallInset: undefined },
        {
            pieceRepeat: [1, 2],
            pieceScale: 0.91,
            pieceTurns: 0,
            pieceWallInset: undefined,
        },
    );
    // The frame's inner faces stand 0.01 inside the soil the patch covers,
    // which is this much of the patch along each side.
    assert.ok(options.pieceWallInset);
    assert.ok(Math.abs(options.pieceWallInset[0] * 0.78 - 0.01) < 1e-9);
    assert.ok(Math.abs(options.pieceWallInset[1] * 1.68 - 0.01) < 1e-9);

    assert.deepEqual(
        resolveRaisedBedMulchPieceOptions({
            mask: 255,
            scale: [1.68, 1, 0.78],
        }).pieceRepeat,
        [2, 1],
    );
    assert.deepEqual(
        resolveRaisedBedMulchPieceOptions({ mask: 255, scale: [0.9, 1, 0.9] })
            .pieceRepeat,
        [1, 1],
    );
});

test('a field patch keeps every piece on the low tier, a whole bed thins', () => {
    for (const scale of [
        [0.285, 1, 0.27],
        [0.27, 1, 0.285],
    ] satisfies [number, number, number][]) {
        assert.equal(
            resolveRaisedBedMulchPieceDetail({ scale }, 'reduced'),
            'full',
        );
        assert.equal(
            resolveRaisedBedMulchPieceDetail({ scale }, 'full'),
            'full',
        );
    }
    for (const scale of [
        [1.78, 1, 0.78],
        [0.78, 1, 1.78],
    ] satisfies [number, number, number][]) {
        assert.equal(
            resolveRaisedBedMulchPieceDetail({ scale }, 'reduced'),
            'reduced',
        );
        assert.equal(
            resolveRaisedBedMulchPieceDetail({ scale }, 'full'),
            'full',
        );
    }
});
