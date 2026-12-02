import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GardenStack } from '../types/Stack';
import { resolveMagicSnowCoverAreas } from './magicSnowCoverAreas';
import { magicSnowBlockName } from './magicSnowfallAreas';

function stack(x: number, z: number, ...names: string[]): GardenStack {
    return {
        position: { x, y: 0, z },
        blocks: names.map((name, index) => ({
            id: `${x}:${z}:${index}`,
            name,
            rotation: 0,
        })),
    };
}

describe('magic snow cover areas', () => {
    it('has no cover without a magic snow block', () => {
        assert.deepEqual(resolveMagicSnowCoverAreas(undefined), []);
        assert.deepEqual(
            resolveMagicSnowCoverAreas([
                stack(0, 0, 'Block_Snow'),
                stack(1, 0, 'Block_Grass'),
            ]),
            [],
        );
    });

    it('covers the tile of a lone magic block, keyed by the block', () => {
        assert.deepEqual(
            resolveMagicSnowCoverAreas([
                stack(3, -2, 'Block_Grass', magicSnowBlockName),
                stack(4, -2, 'Block_Grass'),
            ]),
            [{ key: '3:-2:1', x: 3, z: -2, halfWidth: 0.5, halfDepth: 0.5 }],
        );
    });

    it('covers the whole patch of snow a magic block lies in', () => {
        assert.deepEqual(
            resolveMagicSnowCoverAreas([
                stack(0, 0, 'Block_Snow'),
                stack(1, 0, 'Block_Snow_Angle'),
                stack(2, 0, magicSnowBlockName),
                stack(2, 1, 'Block_Snow_Corner'),
                stack(8, 8, magicSnowBlockName),
            ]),
            [
                { key: '2:0:0', x: 1, z: 0.5, halfWidth: 1.5, halfDepth: 1 },
                { key: '8:8:0', x: 8, z: 8, halfWidth: 0.5, halfDepth: 0.5 },
            ],
        );
    });
});
