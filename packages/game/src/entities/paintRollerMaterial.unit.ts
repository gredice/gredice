import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, MeshStandardMaterial, Scene } from 'three';
import {
    gameBackgroundPalettes,
    getGameBackgroundPaletteIndexByKey,
    getNextGameBackgroundPaletteIndex,
} from '../scene/backgroundPalettes';
import {
    acquirePaintRollerMaterial,
    setPaintRollerColor,
} from './paintRollerMaterial';

test('paint cycles with the sky selection and restores the authored blue on return or rollback', () => {
    const original = new Color('#2c5b98');
    const paint = new Color();
    let index = getGameBackgroundPaletteIndexByKey(null);
    setPaintRollerColor(paint, original, index);
    assert.ok(paint.equals(original));
    for (const palette of gameBackgroundPalettes) {
        if (palette.kind !== 'color') continue;
        const previous = paint.clone();
        const next = getNextGameBackgroundPaletteIndex(index);
        setPaintRollerColor(paint, original, next);
        assert.equal(
            `#${paint.clone().multiplyScalar(3.2).getHexString()}`,
            palette.dayColor,
        );
        setPaintRollerColor(paint, original, index);
        assert.ok(paint.equals(previous));
        setPaintRollerColor(paint, original, next);
        index = next;
    }
    setPaintRollerColor(
        paint,
        original,
        getNextGameBackgroundPaletteIndex(index),
    );
    assert.equal(paint.getHexString(), '2c5b98');
});

test('rollers share one lit sleeve per scene until the last release, leaving the GLTF alone', () => {
    const scene = new Scene();
    const source = new MeshStandardMaterial({
        color: '#2c5b98',
        roughness: 0.35,
    });
    const first = acquirePaintRollerMaterial(scene, source);
    const second = acquirePaintRollerMaterial(scene, source);
    const other = acquirePaintRollerMaterial(new Scene(), source);
    const paint = first.material;
    assert.ok(paint instanceof MeshStandardMaterial);
    assert.equal(paint, second.material);
    assert.notEqual(paint, other.material);
    assert.equal(paint.roughness, source.roughness);
    setPaintRollerColor(
        paint.color,
        source.color,
        getGameBackgroundPaletteIndexByKey('mint'),
    );
    assert.ok(!paint.color.equals(source.color));
    assert.ok(other.material instanceof MeshStandardMaterial);
    assert.ok(other.material.color.equals(source.color));
    let disposals = 0;
    paint.addEventListener('dispose', () => disposals++);
    first.release();
    assert.equal(disposals, 0);
    second.release();
    assert.equal(disposals, 1);
    other.release();
    source.dispose();
});
