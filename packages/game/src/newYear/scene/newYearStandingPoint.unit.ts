import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import {
    createGardenAvatarCollisionWorld,
    getGardenAvatarRoamTargets,
} from '../../entities/avatar/gardenAvatarMovement';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import {
    createGardenFootprintBlockLookup,
    resolveGardenFootprintVolumes,
} from '../../scene/weather/gardenFootprint';
import { findNewYearView } from './newYearStandingPoint';

const blockData = getLocalSandboxBlockData();
const lookup = createGardenFootprintBlockLookup(blockData);

/** Tiles `[x, z, ...blocks from the ground up]`. */
function createGarden(tiles: [x: number, z: number, ...blocks: string[]][]) {
    const stacks = tiles.map(([x, z, ...names]) => ({
        blocks: names.map((name, index) => ({
            id: `${x}:${z}:${index}`,
            name,
            rotation: 0,
        })),
        position: new Vector3(x, 0, z),
    }));
    return {
        columns: resolveGardenFootprintVolumes(stacks, lookup).columns,
        world: createGardenAvatarCollisionWorld({ blockData, stacks }),
    };
}

function createLawn(
    size: number,
    standing: Readonly<Record<string, string>> = {},
) {
    const tiles: [x: number, z: number, ...blocks: string[]][] = [];
    for (let x = -size; x <= size; x += 1) {
        for (let z = -size; z <= size; z += 1) {
            const block = standing[`${x}:${z}`];
            tiles.push(
                block ? [x, z, 'Block_Grass', block] : [x, z, 'Block_Grass'],
            );
        }
    }
    return createGarden(tiles);
}

test('stands on the ground nearest to where the overview looked', () => {
    const { place } = findNewYearView({
        ...createGarden([
            [0, 0, 'Block_Grass'],
            [9, 0, 'Block_Grass'],
        ]),
        preferredYaw: 0,
        target: { x: 7, z: 1 },
    });
    assert.deepEqual(place, { x: 9, y: 0.4, z: 0 });
});

test('stays near the target and keeps the heading on an open lawn', () => {
    const { place, yaw } = findNewYearView({
        ...createLawn(6),
        preferredYaw: 0.7,
        target: { x: 0, z: 0 },
    });
    assert.ok(Math.hypot(place.x, place.z) <= 2.7);
    assert.ok(Math.abs(yaw - 0.7) < 0.8);
});

test('never stands in a tree or right against one', () => {
    const { place } = findNewYearView({
        ...createLawn(5, { '0:0': 'Tree' }),
        preferredYaw: 0,
        target: { x: 0, z: 0 },
    });
    assert.ok(Math.hypot(place.x, place.z) >= 1.4);
    assert.ok(Math.hypot(place.x, place.z) <= 4);
});

test('leaves the place of the own avatar free', () => {
    const { place } = findNewYearView({
        ...createLawn(4),
        avoid: [{ x: 0, z: 0 }],
        preferredYaw: 0,
        target: { x: 0, z: 0 },
    });
    assert.ok(Math.hypot(place.x, place.z) >= 0.9);
});

test('turns away from a wall of trees', () => {
    const trees = Object.fromEntries(
        [-3, -2, -1, 0, 1, 2, 3].map((x) => [`${x}:-2`, 'Tree']),
    );
    const { place, yaw } = findNewYearView({
        ...createLawn(4, trees),
        preferredYaw: 0,
        target: { x: 0, z: 0 },
    });
    // Yaw 0 looks along -z, where the trees stand.
    assert.ok(place.z > -2);
    assert.ok(Math.cos(yaw) < 0.8);
});

test('faces what there is to see in a small garden', () => {
    const { place, yaw } = findNewYearView({
        ...createGarden([
            [0, 0, 'Block_Grass'],
            [1, 0, 'Block_Grass'],
            [5, 0, 'Block_Grass', 'Tree'],
        ]),
        // The overview looks along -z, past the tree.
        preferredYaw: 0,
        target: { x: 0, z: 0 },
    });
    assert.ok(place.x <= 1);
    // The tree stands towards +x, which is a yaw of -90 degrees.
    const treeYaw = Math.atan2(-(5 - place.x), place.z);
    assert.ok(Math.abs(yaw - treeYaw) < 0.75);
});

test('uses the centre of a garden without free ground', () => {
    const garden = createGarden([
        [2, 2, 'Block_Grass', 'Tree'],
        [4, 2, 'Block_Grass', 'Tree'],
    ]);
    assert.equal(getGardenAvatarRoamTargets(garden.world).length, 0);
    const { place } = findNewYearView({
        ...garden,
        preferredYaw: 0,
        target: { x: 0, z: 0 },
    });
    assert.equal(place.x, 3);
    assert.equal(place.z, 2);
    assert.ok(Number.isFinite(place.y));
});

test('has a place even in an empty garden', () => {
    assert.deepEqual(
        findNewYearView({
            ...createGarden([]),
            preferredYaw: 1,
            target: { x: 5, z: 5 },
        }),
        { place: { x: 0, y: 0, z: 0 }, yaw: 1 },
    );
});
