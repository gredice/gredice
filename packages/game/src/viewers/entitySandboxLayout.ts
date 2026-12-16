import { getDefaultGardenBlockRotation } from '@gredice/js/gardenBlockDefaultRotation';
import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import { Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import type { Block } from '../types/Block';
import type { Stack } from '../types/Stack';
import { getBlockHitboxSize } from '../utils/blockHitbox';
import { raisedBedFieldSectionCount } from '../utils/raisedBedBlocks';

function createEntitySandboxBlock(
    name: string,
    index: number,
    rotation: number,
    variant?: number,
): Block {
    return {
        id: `entity-sandbox:${name}:${index}`,
        name,
        rotation,
        variant:
            variant ??
            (name === 'PineAdvent' ? 100 : name === 'Horse' ? 0 : undefined),
    };
}

export function createEntitySandboxStacks({
    blockNames,
    columns,
    rotation,
    variant,
}: {
    blockNames: readonly string[];
    columns: number;
    rotation?: number;
    variant?: number;
}): Stack[] {
    if (blockNames.length === 1) {
        return [
            {
                position: new Vector3(),
                blocks: [
                    createEntitySandboxBlock(
                        blockNames[0],
                        0,
                        rotation ??
                            getDefaultGardenBlockRotation(blockNames[0]),
                        variant,
                    ),
                ],
            },
        ];
    }
    const catalog = new Map(
        getLocalSandboxBlockData().map((data) => [data.information.name, data]),
    );
    const count = Number.isFinite(columns)
        ? Math.max(1, Math.floor(columns))
        : 1;
    const stacks: Stack[] = [];
    // A block is anchored at the first occupied tile, not at the middle of
    // its hitbox. Keep anchors integral and allow room for overhanging roofs.
    let nextRow = 0;
    let bottom = 0;
    for (let start = 0; start < blockNames.length; start += count) {
        const row = blockNames.slice(start, start + count).map((name) => {
            const data = catalog.get(name);
            const turns = rotation ?? getDefaultGardenBlockRotation(name);
            const turned = Math.abs(Math.round(turns)) % 2 === 1;
            const span = getGardenBlockSpan(
                name === 'Raised_Bed'
                    ? {
                          attributes: {
                              spanWidth: 1,
                              spanDepth: raisedBedFieldSectionCount,
                          },
                      }
                    : data,
                turns,
            );
            const box = getBlockHitboxSize(data);
            return {
                name,
                turns,
                span,
                // At the diagonal camera angle the tops of tall props can hide
                // the row behind them even when their ground tiles are clear.
                gap: Math.max(0.5, box.height / Math.SQRT2),
                overhangX: Math.max(
                    0,
                    ((turned ? box.depth : box.width) - span.width) / 2,
                ),
                overhangZ: Math.max(
                    0,
                    ((turned ? box.width : box.depth) - span.depth) / 2,
                ),
            };
        });
        const top = Math.ceil(
            nextRow + Math.max(...row.map((item) => item.overhangZ)),
        );
        let nextColumn = -row[0].overhangX;
        let right = 0;
        for (const { name, turns, span, overhangX, overhangZ, gap } of row) {
            const left = Math.ceil(nextColumn + overhangX);
            stacks.push({
                position: new Vector3(left, 0, top),
                blocks: [
                    createEntitySandboxBlock(
                        name,
                        stacks.length,
                        turns,
                        variant,
                    ),
                ],
            });
            right = left + span.width + overhangX;
            nextColumn = right + gap;
            const back = top + span.depth + overhangZ;
            bottom = Math.max(bottom, back);
            nextRow = Math.max(nextRow, back + gap);
        }
        const offset = Math.floor((right - row[0].overhangX) / 2);
        for (let i = start; i < stacks.length; i++)
            stacks[i].position.x -= offset;
    }
    const offset = Math.floor(bottom / 2);
    for (const stack of stacks) stack.position.z -= offset;
    return stacks;
}
