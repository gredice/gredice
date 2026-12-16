import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveGardenBlockPlacement } from '../gardenBlocks';
import { validateNewRotatedBlockPlacement } from '../rotatedBlockPlacement';
import { getDefaultGardenBlockRotation } from './index';

test('the initial turn fits the automatic placement and player turns recheck that cell', () => {
    const blockName = 'LemonadeStand';
    const blockData = [
        {
            information: { name: blockName },
            attributes: {
                height: 2,
                spanWidth: 3,
                spanDepth: 2,
                stackable: false,
            },
        },
        {
            information: { name: 'Stone' },
            attributes: { height: 1, stackable: false },
        },
    ];
    const snapshot = {
        stacks: [{ positionX: 0, positionY: 2, blocks: ['stone'] }],
        blocks: [{ id: 'stone', name: 'Stone', rotation: 0 }],
    };
    const preferredPosition = { x: 0, y: 0 };
    assert.equal(getDefaultGardenBlockRotation(blockName), 2);
    const automatic = resolveGardenBlockPlacement({
        blockName,
        stacks: snapshot.stacks,
        blockNameById: new Map(
            snapshot.blocks.map((block) => [block.id, block.name]),
        ),
        blockDataByName: new Map(
            blockData.map((block) => [block.information.name, block]),
        ),
        preferredPosition,
    });
    assert.ok(automatic.valid);
    const { x, y } = automatic.placement;
    assert.deepEqual({ x, y }, preferredPosition);

    // The stone blocks a 2 × 3 footprint, but leaves the original 3 × 2 clear.
    for (const rotation of [undefined, 0, 1, 2, 3]) {
        const result = validateNewRotatedBlockPlacement({
            blockName,
            blockData,
            snapshot,
            position: { x, y },
            rotation,
        });
        assert.equal(result.valid, rotation !== 1 && rotation !== 3);
    }
});
