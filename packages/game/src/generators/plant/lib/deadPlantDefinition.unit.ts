import assert from 'node:assert/strict';
import test from 'node:test';
import { cropLeafPalette, cropStemPalette } from './cropPalette';
import {
    applyPlantCondition,
    getDeadPlantDefinition,
    getLivingPlantDefinition,
} from './deadPlantDefinition';
import {
    getInGamePlantDefinition,
    resolveInGamePlantPreset,
} from './inGamePlantPresets';
import { plantTypes } from './plant-definitions';

function resolvePreset(label: string) {
    const preset = resolveInGamePlantPreset([label]);
    assert.ok(preset, label);
    return preset;
}

test('every plant preset has a dead variant of the same species', () => {
    const definitions = Object.values(plantTypes);
    assert.equal(definitions.length, 50);

    for (const definition of definitions) {
        const dead = getDeadPlantDefinition(definition);

        assert.equal(dead.condition, 'dead', definition.key);
        assert.equal(definition.condition, undefined, definition.key);
        // The seed and the skeleton come from these, so a plant that dies
        // collapses where it stood instead of turning into another plant.
        assert.equal(dead.key, definition.key);
        assert.equal(dead.name, definition.name);
        assert.equal(dead.development, definition.development);
        assert.equal(dead.height, definition.height);
        assert.equal(dead.leaf.type, definition.leaf.type);
        assert.equal(dead.leaf.size, definition.leaf.size);
        assert.notEqual(dead.leaf.color, definition.leaf.color);
    }
});

test('dead variants stay the same object, so plant caches stay warm', () => {
    const tomato = resolvePreset('Rajčica');

    for (const supported of [false, true]) {
        for (const style of ['chunky', 'default'] as const) {
            const living = getInGamePlantDefinition(tomato, supported, style);
            const dead = getInGamePlantDefinition(
                tomato,
                supported,
                style,
                'dead',
            );

            assert.notEqual(dead, living);
            assert.equal(dead.style, living.style);
            assert.equal(dead.development, living.development);
            assert.equal(
                dead,
                getInGamePlantDefinition(tomato, supported, style, 'dead'),
            );
            assert.equal(getDeadPlantDefinition(dead), dead);
            assert.equal(applyPlantCondition(living, 'healthy'), living);
            // The living plant tells how large the dead one stood.
            assert.equal(getLivingPlantDefinition(dead), living);
            assert.equal(getLivingPlantDefinition(living), living);
        }
    }
});

test('blades turn brown, grasses and alliums bleach to straw', () => {
    for (const [label, color] of [
        ['Rajčica', cropLeafPalette.crumpled],
        ['Salata', cropLeafPalette.crumpled],
        ['Mrkva', cropLeafPalette.crumpled],
        ['Luk', cropLeafPalette.dry],
        ['Češnjak', cropLeafPalette.dry],
    ] as const) {
        const dead = getDeadPlantDefinition(resolvePreset(label).definition);
        assert.equal(dead.leaf.color, color, label);
    }
});

test('soft stems dry to straw, woody ones keep their bark', () => {
    const tomato = resolvePreset('Rajčica').definition;
    const raspberry = resolvePreset('Malina').definition;

    assert.equal(
        getDeadPlantDefinition(tomato).stem.color,
        cropStemPalette.dry,
    );
    assert.equal(raspberry.development.axes.habit, 'woody');
    assert.equal(getDeadPlantDefinition(raspberry).stem, raspberry.stem);
});
