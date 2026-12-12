import assert from 'node:assert/strict';
import test from 'node:test';
import { Box2, DataTexture } from 'three';
import { createPlantSpriteSheet } from './plantSpriteAtlasUploads';

test('one initial upload then only changed strips, coalesced across batches', () => {
    const sheet = createPlantSpriteSheet(12, 64);
    const { texture } = sheet;
    const copies: number[][] = [];
    function flush() {
        sheet.flushUploads({
            copyTextureToTexture(source, destination, box, position) {
                assert.ok(source instanceof DataTexture);
                assert.notEqual(source, destination);
                assert.equal(source.image.data, sheet.pixels);
                assert.equal(destination, texture);
                assert.ok(box instanceof Box2);
                assert.equal(position, box.min);
                copies.push([box.min.x, box.min.y, box.max.x, box.max.y]);
            },
        });
    }
    sheet.changed(0);
    sheet.changed(1);
    flush();
    assert.equal(texture.version, 1);
    assert.equal(copies.length, 0);
    texture.onUpdate?.(texture);

    // A placeholder followed by its bake only needs the final pixels.
    for (const slot of [1, 1, 2, 13, 14, 37]) sheet.changed(slot);
    flush();
    flush();
    assert.deepEqual(copies, [
        [64, 0, 192, 128],
        [64, 192, 128, 256],
    ]);
    assert.equal(texture.version, 1);
    sheet.dispose();
});

test('dense, WebGPU and failed partial uploads fall back to the full CPU image', () => {
    const sheet = createPlantSpriteSheet(12, 64);
    const { texture } = sheet;
    let attempts = 0;
    const broken = {
        copyTextureToTexture() {
            attempts++;
            throw new Error('device unavailable');
        },
    };
    sheet.changed(0);
    texture.onUpdate?.(texture);
    for (let slot = 0; slot < 144; slot++) sheet.changed(slot);
    sheet.flushUploads(broken);
    assert.equal(attempts, 0);
    assert.equal(texture.version, 2);

    texture.onUpdate?.(texture);
    sheet.changed(1);
    sheet.flushUploads(null);
    sheet.changed(2);
    sheet.flushUploads(null);
    assert.equal(texture.version, 3);

    texture.onUpdate?.(texture);
    sheet.changed(3);
    sheet.flushUploads(broken);
    assert.equal(attempts, 1);
    assert.equal(texture.version, 4);

    texture.onUpdate?.(texture);
    sheet.changed(4);
    sheet.dispose();
    sheet.changed(5);
    sheet.flushUploads(broken);
    assert.equal(attempts, 1);
    assert.equal(texture.version, 5);
    sheet.dispose();
});
