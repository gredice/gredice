import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createGardenBlockPlacementValidator,
    type GardenBlockStack,
} from '@gredice/js/gardenBlocks';
import { winterCollectionNames } from '@gredice/js/winterCollection';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { createWinterGarden, winterGardens } from './winterGardens';

const catalogue = new Map(
    getLocalSandboxBlockData().map((row) => [row.information.name, row]),
);

test('the starter gardens show every winter piece and return fresh stacks and positions', () => {
    const seen = new Set<string>();
    for (const { id } of winterGardens) {
        const stacks = createWinterGarden(id);
        const second = createWinterGarden(id);
        assert.deepEqual(stacks, second);
        assert.equal(stacks.length, 25);
        assert.notEqual(stacks[0].position, second[0].position);
        assert.notEqual(stacks[0].blocks[0], second[0].blocks[0]);
        for (const stack of stacks)
            for (const { name } of stack.blocks) seen.add(name);
    }
    assert.deepEqual(
        winterCollectionNames.filter((name) => !seen.has(name)),
        [],
    );
});

for (const { id } of winterGardens) {
    test(`${id} can be assembled with ordinary sandbox placement rules`, () => {
        const pieces = createWinterGarden(id);
        const stacks: GardenBlockStack[] = pieces.map(({ position }) => ({
            positionX: position.x,
            positionY: position.z,
            blocks: [],
        }));
        const blockNameById = new Map<string, string>();
        const blockRotationById = new Map<string, number>();
        // Place every support before items spanning multiple cells.
        for (
            let level = 0;
            level < Math.max(...pieces.map((p) => p.blocks.length));
            level++
        ) {
            for (const [index, stack] of pieces.entries()) {
                const block = stack.blocks[level];
                if (!block) continue;
                assert.ok(!blockNameById.has(block.id), block.id);
                assert.ok(catalogue.has(block.name), block.name);
                const validator = createGardenBlockPlacementValidator({
                    stacks,
                    blockNameById,
                    blockRotationById,
                    blockDataByName: catalogue,
                    blockName: block.name,
                });
                const result = validator.validate(
                    { x: stack.position.x, y: stack.position.z },
                    block.rotation,
                );
                if (!result.valid)
                    assert.fail(
                        `${block.id} ${block.name} at ${stack.position.toArray()}: ${result.error}`,
                    );
                stacks[index].blocks.push(block.id);
                blockNameById.set(block.id, block.name);
                blockRotationById.set(block.id, block.rotation);
            }
        }
    });
}
