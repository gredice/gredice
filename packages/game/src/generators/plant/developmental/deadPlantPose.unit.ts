import assert from 'node:assert/strict';
import test from 'node:test';
import { type Matrix4, Vector3 } from 'three';
import { getDeadPlantDefinition } from '../lib/deadPlantDefinition';
import {
    buildGeneratedPlantRenderData,
    generatePlantTopology,
} from '../lib/generatedPlantRenderData';
import {
    getInGamePlantDefinition,
    getInGamePlantInstanceScale,
    resolveInGamePlantPreset,
} from '../lib/inGamePlantPresets';
import type { PlantStyle } from '../lib/plant-definition-types';
import { type PlantDefinition, plantTypes } from '../lib/plant-definitions';
import { getPlantLeafGeometry } from '../lib/plantLeafGeometry';
import type { PlantRenderData } from '../lib/plantRenderData';
import { getWitheredLeafTip } from '../lib/witheredLeafShape';

/** Width of one field of a raised bed, in world units. */
const FIELD_WIDTH = 0.27;

const styles = ['chunky', 'default'] as const satisfies PlantStyle[];

/** Names the garden uses for the presets it does not find by their key. */
const presetLabels: Partial<Record<string, string>> = {
    bean: 'Grah',
    greenbean: 'Mahuna',
};

const presets = Object.entries(plantTypes).map(([key, definition]) => {
    const preset = resolveInGamePlantPreset([presetLabels[key] ?? key]);
    assert.ok(preset, key);
    assert.equal(preset.definition.key, definition.key, key);
    return { key, preset };
});

function renderPlant(
    plantDefinition: PlantDefinition,
    {
        generation = 12,
        renderDetailedGeometry = true,
        variant = 0,
    }: {
        generation?: number;
        renderDetailedGeometry?: boolean;
        variant?: number;
    } = {},
): PlantRenderData {
    return buildGeneratedPlantRenderData({
        flowerGrowth: 1,
        fruitGrowth: 1,
        plantDefinition,
        renderDetailedGeometry,
        showFlowers: true,
        showLeaves: true,
        showProduce: true,
        topology: generatePlantTopology({
            generation,
            plantDefinition,
            seed: `${plantDefinition.key}:${variant}`,
        }),
    });
}

/** Every plant the garden can draw, dead and alive, in each of its forms. */
function* deadAndLivingPlants() {
    for (const { key, preset } of presets) {
        for (const style of styles) {
            for (const supported of [false, true]) {
                const definition = getInGamePlantDefinition(
                    preset,
                    supported,
                    style,
                    'dead',
                );
                const living = getInGamePlantDefinition(
                    preset,
                    supported,
                    style,
                );
                for (const generation of [5.4, 12]) {
                    for (const variant of [0, 1]) {
                        yield {
                            dead: renderPlant(definition, {
                                generation,
                                variant,
                            }),
                            definition,
                            label: `${key} ${style} ${supported ? 'staked' : 'free'} at ${generation} #${variant}`,
                            living: renderPlant(living, {
                                generation,
                                variant,
                            }),
                            scale: getInGamePlantInstanceScale(preset, 1),
                        };
                    }
                }
            }
        }
    }
}

function getStemEnds(data: PlantRenderData) {
    return data.stemSegments.flatMap(({ matrix }) => [
        new Vector3(0, 0, 0).applyMatrix4(matrix),
        new Vector3(0, 1, 0).applyMatrix4(matrix),
    ]);
}

function getPosition(matrix: Matrix4) {
    return new Vector3().setFromMatrixPosition(matrix);
}

/** Length of the longest drawn leaf, in a straight line from base to tip. */
function getLongestLeaf(data: PlantRenderData, definition: PlantDefinition) {
    const { y, z } = getWitheredLeafTip(
        definition.leaf.type,
        definition.style ?? 'default',
    );
    return Math.max(
        ...data.leaves.map((matrix) =>
            new Vector3(0, y, z)
                .applyMatrix4(matrix)
                .distanceTo(getPosition(matrix)),
        ),
    );
}

/** How far the drawn leaves, stems and fruit reach along the soil. */
function getReach(data: PlantRenderData, definition: PlantDefinition) {
    const leaf = getPlantLeafGeometry(
        definition.leaf.type,
        'full',
        definition.style,
        definition.condition,
    ).getAttribute('position');
    const point = new Vector3();
    let reach = 0;
    for (const matrix of data.leaves) {
        for (let index = 0; index < leaf.count; index += 1) {
            point.fromBufferAttribute(leaf, index).applyMatrix4(matrix);
            reach = Math.max(reach, Math.hypot(point.x, point.z));
        }
    }
    for (const { x, z } of [
        ...getStemEnds(data),
        ...data.vegetables.map(({ matrix }) => getPosition(matrix)),
    ]) {
        reach = Math.max(reach, Math.hypot(x, z));
    }
    return reach;
}

test('every plant in the garden can die, in either style, staked or not', () => {
    let plants = 0;
    for (const { dead, label, living } of deadAndLivingPlants()) {
        plants += 1;
        for (const matrix of [
            ...dead.leaves,
            ...dead.stemSegments.map((segment) => segment.matrix),
            ...dead.vegetables.map((vegetable) => vegetable.matrix),
        ]) {
            assert.ok(matrix.elements.every(Number.isFinite), label);
        }
        for (const { endRadius, startRadius } of dead.stemSegments) {
            assert.ok(startRadius > 0 && endRadius > 0, label);
        }

        // It keeps some dry leaves and all of its fruit, but no flowers.
        assert.ok(dead.leaves.length > 0, `${label} has no leaves`);
        assert.ok(dead.leaves.length <= living.leaves.length, label);
        assert.equal(dead.leafColors.length, dead.leaves.length, label);
        assert.equal(dead.vegetables.length, living.vegetables.length, label);
        assert.equal(dead.flowers.length, 0, label);
        for (const { b, g, r } of dead.leafColors) {
            assert.ok(r > g && g > b, `${label} has a leaf that is not brown`);
        }
    }
    assert.equal(plants, 50 * 2 * 2 * 2 * 2);
});

test('dead plants come to rest on the soil of their own field', () => {
    for (const {
        dead,
        definition,
        label,
        living,
        scale,
    } of deadAndLivingPlants()) {
        for (const { y } of [
            ...getStemEnds(dead),
            ...dead.leaves.map(getPosition),
        ]) {
            assert.ok(y >= -1e-6, `${label} has a part under the soil`);
        }
        assert.ok(
            dead.lodSummary.height <= living.lodSummary.height + 1e-6,
            `${label} grew taller as it died`,
        );
        assert.ok(
            getLongestLeaf(dead, definition) * scale < FIELD_WIDTH,
            `${label} has a leaf wider than its field`,
        );
        // Bare canes and branches stay up where the living ones were.
        if (definition.development.axes.habit !== 'woody') {
            const reach = getReach(dead, definition) * scale;
            assert.ok(
                reach < FIELD_WIDTH * 1.55,
                `${label} reaches ${reach.toFixed(2)}`,
            );
        }
    }
});

test('climbers fold to the ground unless a stake holds them', () => {
    for (const { key, preset } of presets) {
        if (
            preset.definition.height < 3 ||
            preset.definition.development.axes.habit === 'woody'
        ) {
            continue;
        }
        const getHeightLeft = (supported: boolean) =>
            renderPlant(
                getInGamePlantDefinition(preset, supported, 'chunky', 'dead'),
            ).lodSummary.height /
            renderPlant(getInGamePlantDefinition(preset, supported, 'chunky'))
                .lodSummary.height;

        assert.ok(getHeightLeft(false) < 0.35, `${key} still stands`);
        assert.ok(getHeightLeft(true) > 0.5, `${key} fell off its stake`);
    }
});

test('rosettes and grasses collapse in one piece', () => {
    let plants = 0;
    for (const { key, preset } of presets) {
        const { architecture } = preset.definition.development;
        if (architecture !== 'rosette' && architecture !== 'clump') {
            continue;
        }
        plants += 1;
        for (const variant of [0, 1, 2, 3]) {
            const dead = renderPlant(
                getInGamePlantDefinition(preset, false, 'chunky', 'dead'),
                { variant },
            );
            const living = renderPlant(
                getInGamePlantDefinition(preset, false, 'chunky'),
                { variant },
            );
            assert.equal(dead.leaves.length, living.leaves.length, key);

            // They have no stem to drop leaves from, so every leaf still
            // starts at the crown or at the end of its own stalk.
            const stalkEnds = getStemEnds(dead);
            for (const base of dead.leaves.map(getPosition)) {
                assert.ok(
                    Math.hypot(base.x, base.z) < 0.12 ||
                        stalkEnds.some((end) => end.distanceTo(base) < 1e-6),
                    `${key} has a loose leaf`,
                );
            }
        }
    }
    assert.ok(plants > 0);
});

test('woody plants keep their branches and lose most of their leaves', () => {
    const woody = Object.values(plantTypes).filter(
        ({ development }) => development.axes.habit === 'woody',
    );
    assert.ok(woody.length > 0);

    for (const definition of woody) {
        const living = renderPlant(definition);
        let leavesLeft = 0;
        for (const variant of [0, 1, 2, 3]) {
            const dead = renderPlant(getDeadPlantDefinition(definition), {
                variant,
            });
            leavesLeft += dead.leaves.length / living.leaves.length / 4;
            assert.ok(
                dead.lodSummary.height > living.lodSummary.height * 0.6,
                `${definition.key} fell over`,
            );
        }
        assert.ok(leavesLeft < 0.85, `${definition.key} is still in leaf`);
    }
});

test('a dead plant falls the same way every time it is built', () => {
    const definition = getDeadPlantDefinition(plantTypes.tomato);

    assert.deepEqual(renderPlant(definition), renderPlant(definition));
    assert.notDeepEqual(
        renderPlant(definition),
        renderPlant(definition, { variant: 1 }),
    );
});

test('the far card is sized to the heap the near view draws', () => {
    for (const { key, preset } of presets) {
        const definition = getInGamePlantDefinition(
            preset,
            false,
            'chunky',
            'dead',
        );
        const { lodSummary } = renderPlant(definition);

        assert.deepEqual(
            renderPlant(definition, { renderDetailedGeometry: false })
                .lodSummary,
            lodSummary,
            key,
        );
        assert.equal(lodSummary.condition, 'dead');
        assert.equal(lodSummary.foliageColor, definition.leaf.color);
        assert.equal(lodSummary.stemColor, definition.stem.color);
    }
    assert.equal(
        renderPlant(plantTypes.tomato).lodSummary.condition,
        undefined,
    );
});
