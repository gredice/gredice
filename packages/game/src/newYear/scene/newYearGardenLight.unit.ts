import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmbientLight, Color } from 'three';
import { createNewYearGardenLight } from './newYearGardenLight';

const burst = { r: 1, g: 0.2, b: 0.1, strength: 1 };

test('a burst swells on the garden and leaves the light as it was', () => {
    const ambient = new AmbientLight('#445588', 1.8);
    const color = ambient.color.clone();
    const light = createNewYearGardenLight(ambient);
    light.update(burst, 1 / 60);
    // No flash: a sixtieth of a second barely shows.
    assert.ok(ambient.intensity < 1.8 * 1.1);
    for (let index = 0; index < 120; index += 1) light.update(burst, 1 / 60);
    assert.ok(ambient.intensity > 1.8 * 1.8);
    assert.ok(ambient.intensity < 1.8 * 2.1);
    light.restore();
    assert.equal(ambient.intensity, 1.8);
    assert.ok(ambient.color.equals(color));
});

test('keeps what the scene writes meanwhile', () => {
    const ambient = new AmbientLight('#ffffff', 2);
    const light = createNewYearGardenLight(ambient);
    light.update(burst, 0.5);
    // The scene sets only the colour here; the intensity is still ours.
    const night = new Color('#223366');
    ambient.color.copy(night);
    light.update(burst, 0.5);
    light.update(burst, 0.5);
    ambient.intensity = 1.2;
    light.update(burst, 0.5);
    light.restore();
    assert.equal(ambient.intensity, 1.2);
    assert.ok(ambient.color.equals(night));
});
