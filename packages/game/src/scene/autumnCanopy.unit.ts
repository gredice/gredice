import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
    autumnBareRetention,
    autumnBareRetentionSpread,
    canShedAutumnLeaves,
    getAutumnCanopyShadowKey,
    getAutumnCanopyStage,
    getAutumnShrubCanopyStage,
    getAutumnTreeCanopyStage,
    resolveTreeFoliageColorProgress,
} from './autumnCanopy';
import { getAutumnState } from './autumnState';
import { getSeasonState } from './seasonState';

test('bush retention invalidates cached shadows without including evergreen plants', () => {
    const stacks = [
        {
            blocks: [
                { name: 'Bush', id: 'bush', rotation: 0 },
                { name: 'Pine', id: 'pine', rotation: 0 },
            ],
        },
    ];
    assert.equal(getAutumnCanopyShadowKey(stacks, 1), 'bush:full');
    assert.equal(getAutumnCanopyShadowKey(stacks, 0.45), 'bush:thinning');
    assert.equal(getAutumnCanopyShadowKey(stacks, 0.08), 'bush:sparse');
});

test('exported bush variants retain the summer model and use fewer triangles', () => {
    const file = readFileSync(
        new URL(
            '../../../../apps/garden/public/assets/models/Bush.glb',
            import.meta.url,
        ),
    );
    const model = JSON.parse(
        file.toString('utf8', 20, 20 + file.readUInt32LE(12)),
    );
    const triangles = (name: string) => {
        const mesh = model.meshes.find(
            (item: { name: string }) => item.name === name,
        );
        assert.ok(mesh, name);
        return mesh.primitives.reduce(
            (sum: number, primitive: { indices: number }) =>
                sum + model.accessors[primitive.indices].count / 3,
            0,
        );
    };
    assert.equal(triangles('Bush 1'), 340);
    assert.equal(triangles('Bush_AutumnThinning'), 160);
    assert.equal(triangles('Bush_AutumnSparse'), 80);
    assert.equal(triangles('Bush_AutumnBranches'), 168);
    assert.ok(
        triangles('Bush_AutumnThinning') + triangles('Bush_AutumnBranches') <
            triangles('Bush 1'),
    );
});

test('all trees stay full in summer and sparse through the winter handoff', () => {
    for (let index = 0; index < 100; index++) {
        const id = `tree:${index}`;
        assert.equal(getAutumnCanopyStage(1, id), 'full');
        assert.equal(getAutumnCanopyStage(0.45, id), 'thinning');
        for (const date of [
            new Date(2024, 11, 20),
            new Date(2024, 11, 21),
            new Date(2025, 0, 1),
            new Date(2025, 1, 28),
        ]) {
            assert.equal(
                getAutumnCanopyStage(
                    getAutumnState(getSeasonState(date)).leafRetention,
                    id,
                ),
                'sparse',
            );
        }
        assert.equal(
            getAutumnCanopyStage(0.65, id),
            getAutumnCanopyStage(0.65, id),
        );
        assert.equal(getAutumnCanopyStage(NaN, id), 'full');
    }
});

test('exported canopy variants load as named meshes within the original triangle budget', () => {
    const file = readFileSync(
        new URL(
            '../../../../apps/garden/public/assets/models/Tree.glb',
            import.meta.url,
        ),
    );
    assert.equal(file.toString('utf8', 0, 4), 'glTF');
    const model = JSON.parse(
        file.toString('utf8', 20, 20 + file.readUInt32LE(12)),
    );
    const triangles = (name: string) => {
        const mesh = model.meshes.find(
            (item: { name: string }) => item.name === name,
        );
        assert.ok(mesh, name);
        return mesh.primitives.reduce(
            (sum: number, primitive: { indices: number }) =>
                sum + model.accessors[primitive.indices].count / 3,
            0,
        );
    };
    assert.equal(triangles('Tree_AutumnThinning'), 320);
    // One remnant dome since 2026-11-23 (was two clumps, 640).
    assert.equal(triangles('Tree_AutumnSparse'), 320);
    assert.equal(triangles('Tree_AutumnBranches'), 616);
    assert.ok(124 + 320 + 616 < triangles('Tree 1'));
    assert.ok(124 + 640 + 616 < triangles('Tree 1'));
});

function readModelBounds(fileName: string) {
    const file = readFileSync(
        new URL(
            `../../../../apps/garden/public/assets/models/${fileName}`,
            import.meta.url,
        ),
    );
    const model: {
        meshes: {
            name: string;
            primitives: { attributes: { POSITION: number } }[];
        }[];
        accessors: { min: number[]; max: number[] }[];
    } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
    return (name: string) => {
        const mesh = model.meshes.find((item) => item.name === name);
        assert.ok(mesh, name);
        const accessors = mesh.primitives.map(
            (primitive) => model.accessors[primitive.attributes.POSITION],
        );
        return {
            min: [0, 1, 2].map((axis) =>
                Math.min(...accessors.map((item) => item.min[axis])),
            ),
            max: [0, 1, 2].map((axis) =>
                Math.max(...accessors.map((item) => item.max[axis])),
            ),
        };
    };
}

test('the sparse tree remnant sits on the branch tips, not between them', () => {
    // glTF axes: y is up. The remnant dome covers every limb tip: it
    // reaches down past the highest tip, rises above it, and spans the
    // limbs' whole spread. A clump between the limbs (until 2026-12-01)
    // left bare tips sticking out above and around it.
    const bounds = readModelBounds('Tree.glb');
    const sparse = bounds('Tree_AutumnSparse');
    const branches = bounds('Tree_AutumnBranches');
    assert.ok(sparse.min[1] < branches.max[1]);
    assert.ok(sparse.max[1] > branches.max[1]);
    for (const axis of [0, 2]) {
        assert.ok(sparse.min[axis] <= branches.min[axis]);
        assert.ok(sparse.max[axis] >= branches.max[axis]);
    }
});

test('the sparse bush leaves are held up on the twigs, not lying on the ground', () => {
    // The last leaves are a cushion carried by two twigs: it clears the
    // ground and starts below the twig tops, so the twigs run up into it.
    const bounds = readModelBounds('Bush.glb');
    const sparse = bounds('Bush_AutumnSparse');
    const twigs = bounds('Bush_AutumnBranches');
    assert.ok(sparse.min[1] > 0.1);
    assert.ok(sparse.min[1] < twigs.max[1]);
    assert.ok(sparse.max[1] > twigs.max[1]);
});

test('only trees with a canopy shed leaves during the late autumn transition', () => {
    const { leafRetention, fallingLeafIntensity } = getAutumnState(
        getSeasonState(new Date(2026, 11, 2, 12)),
    );
    assert.ok(fallingLeafIntensity > 0);
    const trees = Array.from({ length: 100 }, (_, index) => ({
        id: `tree:${index}`,
    }));
    const shedding = trees.filter((tree) =>
        canShedAutumnLeaves(tree, leafRetention),
    );
    assert.ok(shedding.length > 0 && shedding.length < trees.length);
    assert.deepEqual(
        shedding,
        trees.filter(
            ({ id }) =>
                getAutumnTreeCanopyStage(leafRetention, id) === 'sparse',
        ),
    );
    assert.equal(
        canShedAutumnLeaves({ id: 'tree', kind: 'tree' }, 0.08),
        false,
    );
    assert.equal(
        canShedAutumnLeaves({ id: 'maple', kind: 'maple' }, 0.08),
        true,
    );
    assert.equal(canShedAutumnLeaves({ id: 'bush', kind: 'bush' }, 0.08), true);
});

test('the round tree is bare only once its leaves are gone and regrows in spring', () => {
    const stageOn = (date: Date, id: string) =>
        getAutumnTreeCanopyStage(
            getAutumnState(getSeasonState(date)).leafRetention,
            id,
        );
    for (let index = 0; index < 100; index++) {
        const id = `tree:${index}`;
        // Late autumn keeps the thinning and sparse stages as they were.
        for (const date of [
            new Date(2026, 10, 1, 12),
            new Date(2026, 10, 15, 12),
            new Date(2026, 10, 25, 12),
        ]) {
            const retention = getAutumnState(
                getSeasonState(date),
            ).leafRetention;
            assert.equal(
                getAutumnTreeCanopyStage(retention, id),
                getAutumnCanopyStage(retention, id),
            );
        }
        // Bare from early December to the first days of spring.
        for (const date of [
            new Date(2026, 11, 10, 12),
            new Date(2026, 11, 21, 12),
            new Date(2027, 0, 15, 12),
            new Date(2027, 1, 28, 12),
            new Date(2027, 2, 21, 12),
        ]) {
            assert.equal(stageOn(date, id), 'bare');
        }
        // The crown returns as the sparse stage, then thins in. (Pin moved
        // from 25 to 28 March: each tree's bare threshold is now seeded, so
        // on 25 March some trees are still bare.)
        assert.equal(stageOn(new Date(2026, 2, 28, 12), id), 'sparse');
        assert.equal(stageOn(new Date(2026, 3, 20, 12), id), 'thinning');
        assert.equal(getAutumnTreeCanopyStage(1, id), 'full');
        assert.equal(getAutumnTreeCanopyStage(NaN, id), 'full');
    }
    // Trees lose and regrow their crowns over a few days, not all at once,
    // and every tree is bare at the winter floor.
    const stagesOn = (date: Date) =>
        new Set(
            Array.from({ length: 100 }, (_, index) =>
                stageOn(date, `tree:${index}`),
            ),
        );
    assert.deepEqual(stagesOn(new Date(2026, 10, 29, 12)), new Set(['sparse']));
    assert.deepEqual(
        stagesOn(new Date(2026, 11, 1, 12)),
        new Set(['sparse', 'bare']),
    );
    assert.deepEqual(stagesOn(new Date(2026, 11, 5, 12)), new Set(['bare']));
    assert.deepEqual(
        stagesOn(new Date(2026, 2, 25, 12)),
        new Set(['sparse', 'bare']),
    );
    assert.ok(autumnBareRetention - autumnBareRetentionSpread / 2 > 0.08);
    // The shrub keeps the plain bare threshold.
    assert.equal(getAutumnShrubCanopyStage(autumnBareRetention, 's'), 'bare');
    // A bare tree re-renders cached shadows without its crown.
    assert.equal(
        getAutumnCanopyShadowKey(
            [{ blocks: [{ name: 'Tree', id: 'tree', rotation: 0 }] }],
            0.08,
        ),
        'tree:bare',
    );
});

test('the regrowing tree crown is fresh green in spring, autumn colours in autumn', () => {
    // A bare tree keeps no leaves to turn green, so the crown that returns
    // on 25 March is not the half-turned yellow of the leftover leaves.
    const spring = getSeasonState(new Date(2026, 2, 25, 12));
    assert.ok(getAutumnState(spring).foliageColorProgress > 0.3);
    assert.equal(
        resolveTreeFoliageColorProgress(
            getAutumnState(spring).foliageColorProgress,
            spring.season,
        ),
        0,
    );
    assert.equal(resolveTreeFoliageColorProgress(0.7, 'autumn'), 0.7);
    assert.equal(resolveTreeFoliageColorProgress(1, 'winter'), 1);
});
