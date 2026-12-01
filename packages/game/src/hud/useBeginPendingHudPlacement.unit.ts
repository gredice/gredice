import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlockData } from '@gredice/client';
import { Vector3 } from 'three';
import type { GardenStack } from '../types/Stack';
import { resolvePendingHudPlacementStartCell } from './useBeginPendingHudPlacement';

function createBlockData(name: string, stackable: boolean): BlockData {
    return {
        id: name.length,
        entityType: { id: 8, name: 'block', label: 'Blok' },
        slug: name,
        information: {
            name,
            shortDescription: name,
            fullDescription: name,
            label: name,
        },
        attributes: {
            height: 1,
            stackable,
            type: 'decoration',
            nightOnlyPurchase: false,
        },
        prices: { sunflowers: 10 },
        functions: { recycler: false, raisedBed: false },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
    };
}

const blockData = [
    createBlockData('Tree', true),
    createBlockData('StoneLarge', false),
];

function createStack(x: number, z: number, name: string): GardenStack {
    return {
        position: new Vector3(x, 0, z),
        blocks: [{ id: `${name}:${x}:${z}`, name, rotation: 0 }],
    };
}

test('a tapped item starts on the free cell in the middle of the view', () => {
    assert.deepEqual(
        resolvePendingHudPlacementStartCell({
            blockData,
            blockName: 'Tree',
            cameraSnapshot: { target: [4.2, 0, -2.8] },
            garden: { stacks: [] },
        }),
        { x: 4, z: -3 },
    );
});

test('a tapped item starts beside a taken middle cell', () => {
    const cell = resolvePendingHudPlacementStartCell({
        blockData,
        blockName: 'Tree',
        cameraSnapshot: { target: [0, 0, 0] },
        garden: { stacks: [createStack(0, 0, 'StoneLarge')] },
    });

    assert.notDeepEqual(cell, { x: 0, z: 0 });
    assert.ok(Math.abs(cell.x) <= 1 && Math.abs(cell.z) <= 1);
});

test('without a garden a tapped item starts under the middle of the view', () => {
    assert.deepEqual(
        resolvePendingHudPlacementStartCell({
            blockData,
            blockName: 'Tree',
            cameraSnapshot: { target: [-0.2, 0, 1.6] },
            garden: null,
        }),
        { x: 0, z: 2 },
    );
    assert.deepEqual(
        resolvePendingHudPlacementStartCell({
            blockData,
            blockName: 'Tree',
            cameraSnapshot: null,
            garden: null,
        }),
        { x: 0, z: 0 },
    );
});
