import assert from 'node:assert/strict';
import test from 'node:test';
import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import {
    getLocalSandboxBlockData,
    localSandboxBlockNames,
} from '../localSandboxBlockData';
import { getBlockHitboxSize } from '../utils/blockHitbox';
import { getRaisedBedFootprintSegments } from '../utils/raisedBedBlocks';
import { createEntitySandboxStacks } from './entitySandboxLayout';

test('debug pages use each block default unless a rotation was requested', () => {
    for (const blockNames of [
        ['LemonadeStand'],
        ['LemonadeStand', 'Tree', 'IceCreamCart'],
    ]) {
        for (const rotation of [undefined, 0, 1]) {
            const stacks = createEntitySandboxStacks({
                blockNames,
                columns: 3,
                rotation,
            });
            assert.deepEqual(
                stacks.map((stack) => stack.blocks[0].rotation),
                blockNames.map((name) => rotation ?? (name === 'Tree' ? 0 : 2)),
            );
        }
    }
});

test('the entire sandbox catalog reserves each rotated footprint and any hitbox overhang', () => {
    const catalog = new Map(
        getLocalSandboxBlockData().map((data) => [data.information.name, data]),
    );
    for (const rotation of [undefined, 0, 1, 2, 3]) {
        const stacks = createEntitySandboxStacks({
            blockNames: localSandboxBlockNames,
            rotation,
            columns: 9,
        });
        assert.deepEqual(
            stacks.map((stack) => stack.blocks[0].name),
            localSandboxBlockNames,
        );
        const bounds = stacks.map(({ position: { x, z }, blocks: [block] }) => {
            assert.ok(Number.isInteger(x) && Number.isInteger(z));
            const data = catalog.get(block.name);
            assert.ok(data);
            const span = getGardenBlockSpan(data, block.rotation);
            if (block.name === 'Raised_Bed') {
                for (const { offset } of getRaisedBedFootprintSegments(
                    block.rotation,
                )) {
                    span.width = Math.max(span.width, 1 + Math.round(offset.x));
                    span.depth = Math.max(span.depth, 1 + Math.round(offset.z));
                }
            }
            const box = getBlockHitboxSize(data);
            return {
                name: block.name,
                x: x + (span.width - 1) / 2,
                z: z + (span.depth - 1) / 2,
                width: Math.max(
                    span.width,
                    block.rotation % 2 ? box.depth : box.width,
                ),
                depth: Math.max(
                    span.depth,
                    block.rotation % 2 ? box.width : box.depth,
                ),
            };
        });
        for (const [index, a] of bounds.entries()) {
            for (const b of bounds.slice(index + 1)) {
                const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
                const gapZ = Math.abs(a.z - b.z) - (a.depth + b.depth) / 2;
                assert.ok(
                    Math.max(gapX, gapZ) >= 0.49999,
                    `${a.name} too close to ${b.name} (rotation ${rotation})`,
                );
            }
        }
    }
});

test('rows expand for a multi-tile stall and a rotated raised bed', () => {
    const layout = (rotation: number) =>
        createEntitySandboxStacks({
            blockNames: ['LemonadeStand', 'Bucket', 'Raised_Bed', 'Horse'],
            columns: 2,
            rotation,
        });
    const [stand, bucket, bed, horse] = layout(0);
    assert.ok(bucket.position.x - stand.position.x >= 4);
    assert.ok(bed.position.z - stand.position.z >= 3);
    assert.equal(horse.blocks[0].variant, 0);
    const [rotatedStand, , rotatedBed, rotatedHorse] = layout(1);
    assert.ok(rotatedBed.position.z - rotatedStand.position.z >= 4);
    assert.ok(rotatedHorse.position.x - rotatedBed.position.x >= 3);
    assert.equal(rotatedHorse.blocks[0].id, horse.blocks[0].id);
});

test('single-model previews stay at the origin with their variants', () => {
    const [pine] = createEntitySandboxStacks({
        blockNames: ['PineAdvent'],
        columns: 9,
        rotation: 3,
    });
    assert.deepEqual(pine.position.toArray(), [0, 0, 0]);
    assert.equal(pine.blocks[0].variant, 100);
});
