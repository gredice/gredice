import assert from 'node:assert/strict';
import test from 'node:test';
import { plantTypes } from './plant-presets';
import { bakePlantSprite } from './plantSpriteAtlasRaster';

test('tight cards retain two clear texels around all raster coverage at the original resolution', () => {
    const size = 64;
    let trimmedWidth = false;
    let trimmedHeight = false;
    for (const [definition, generation, elevation] of [
        [plantTypes.cucumber, 12, 0],
        [plantTypes.carrot, 12, Math.PI / 2],
        [plantTypes.spinach, 12, 0],
        [plantTypes.tomato, 2, Math.atan(Math.SQRT1_2)],
    ] as const) {
        const tile = bakePlantSprite({
            definition,
            generation,
            elevation,
            size,
            azimuth: Math.PI / 4,
            variant: 1,
            flowerGrowth: 1,
            fruitGrowth: 1,
        });
        assert.ok(tile);
        assert.equal(tile.pixels.length, size * size * 4);
        const { x, y, width, height } = tile.crop;
        assert.ok(x >= 0 && y >= 0 && x + width <= 1 && y + height <= 1);
        trimmedWidth ||= width < 1;
        trimmedHeight ||= height < 1;
        const columns = [];
        const rows = [];
        for (let i = 0; i < size * size; ++i) {
            if (!tile.pixels[i * 4 + 3]) continue;
            columns.push(i % size);
            rows.push(Math.floor(i / size));
        }
        assert.equal(x * size, Math.min(...columns) - 2);
        assert.equal(y * size, Math.min(...rows) - 2);
        assert.equal((x + width) * size - 1, Math.max(...columns) + 2);
        assert.equal((y + height) * size - 1, Math.max(...rows) + 2);
    }
    assert.ok(trimmedWidth && trimmedHeight);
});
