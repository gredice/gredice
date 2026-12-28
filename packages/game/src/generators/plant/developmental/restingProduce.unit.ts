import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
    buildGeneratedPlantRenderData,
    generatePlantTopology,
} from '../lib/generatedPlantRenderData';
import {
    getInGamePlantDefinition,
    resolveInGamePlantPreset,
} from '../lib/inGamePlantPresets';
import type { PlantStyle } from '../lib/plant-definition-types';
import {
    type PlantDefinition,
    plantTypes,
    type VegetableType,
} from '../lib/plant-definitions';
import {
    getPlantPartSupportPoints,
    measurePlantPartExtent,
} from '../lib/plantPartSupport';
import type { PlantRenderData } from '../lib/plantRenderData';
import { getPlantVegetableGeometry } from '../lib/plantVegetableGeometry';
import type { PlantProduceOrgan } from './developmentalPlantGraph';
import { PRODUCE_SOIL_DEPTH, restLivingFruit } from './restingProduce';

const styles = ['chunky', 'default'] as const satisfies PlantStyle[];

/** Names the garden uses for the presets it does not find by their key. */
const presetLabels: Partial<Record<string, string>> = {
    bean: 'Grah',
    greenbean: 'Mahuna',
};

function renderPlant(
    plantDefinition: PlantDefinition,
    fruitGrowth: number,
    generation: number,
    variant: number,
): PlantRenderData {
    return buildGeneratedPlantRenderData({
        flowerGrowth: 1,
        fruitGrowth,
        plantDefinition,
        renderDetailedGeometry: true,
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

/** Lowest and highest point of a drawn fruit, and the height of its centre. */
function measureVegetable({
    growth,
    matrix,
    type,
}: Pick<PlantRenderData['vegetables'][number], 'growth' | 'matrix' | 'type'>) {
    const extent = measurePlantPartExtent(
        getPlantPartSupportPoints(getPlantVegetableGeometry(type, 'full')),
        matrix,
        growth,
    );
    return { ...extent, centre: new Vector3().setFromMatrixPosition(matrix).y };
}

/** Where the tip of a drawn fruit points. */
function getTipDirection(matrix: Matrix4) {
    return new Vector3(0, 1, 0).transformDirection(matrix);
}

function createFruit(
    produceType: VegetableType,
    pitch: number,
    azimuth = 0.9,
    size = 0.3,
): PlantProduceOrgan {
    return {
        birthGeneration: 0,
        children: [],
        developmentStage: 1,
        health: 1,
        id: 'fruit:0',
        maturityGeneration: 2,
        produceType,
        transform: {
            position: [0, 0, 0],
            rotationRadians: [pitch, azimuth, 0.05],
            scale: [size, size, size],
        },
        type: 'fruit',
    };
}

function getLivingMatrix(organ: PlantProduceOrgan, position: Vector3) {
    const [pitch, azimuth, roll] = organ.transform.rotationRadians;
    return new Matrix4().compose(
        position,
        new Quaternion().setFromEuler(new Euler(pitch, azimuth, roll, 'YXZ')),
        new Vector3(...organ.transform.scale),
    );
}

test('no fruit of a living plant is buried, at any size', () => {
    let resting = 0;
    for (const [key, definition] of Object.entries(plantTypes)) {
        // A storage root or bulb grows in the soil on purpose.
        if (!definition.vegetable.enabled || definition.development.storage) {
            continue;
        }
        const preset = resolveInGamePlantPreset([presetLabels[key] ?? key]);
        assert.ok(preset, key);
        for (const style of styles) {
            for (const supported of [false, true]) {
                const living = getInGamePlantDefinition(
                    preset,
                    supported,
                    style,
                    'healthy',
                );
                for (const generation of [7, 9, 12]) {
                    for (const fruitGrowth of [0.2, 0.6, 1]) {
                        const { vegetables } = renderPlant(
                            living,
                            fruitGrowth,
                            generation,
                            generation % 3,
                        );
                        for (const vegetable of vegetables) {
                            const { bottom, centre } =
                                measureVegetable(vegetable);
                            const depth = centre - bottom;
                            assert.ok(
                                bottom >= -depth * PRODUCE_SOIL_DEPTH - 1e-6,
                                `${key} ${style} generation ${generation.toString()} growth ${fruitGrowth.toString()}: fruit reaches ${bottom.toFixed(4)} under the soil`,
                            );
                            if (bottom < 1e-6) {
                                resting += 1;
                            }
                        }
                    }
                }
            }
        }
    }
    // Zucchini, pumpkins, melons, artichokes and strawberries lie on it.
    assert.ok(resting > 100, resting.toString());
});

test('a fruit that hangs clear of the soil stays as it grew', () => {
    assert.equal(
        restLivingFruit(
            createFruit('tomato', Math.PI),
            new Vector3(0.1, 0.5, 0),
            1,
        ),
        null,
    );
    // Small enough, a fruit near the soil hangs clear too.
    assert.equal(
        restLivingFruit(
            createFruit('pumpkin', Math.PI),
            new Vector3(0, 0.05, 0),
            0.2,
        ),
        null,
    );
});

test('a pumpkin sits on the soil the way it grew', () => {
    const organ = createFruit('pumpkin', Math.PI);
    const position = new Vector3(0.2, 0.01, -0.1);
    const rest = restLivingFruit(organ, position, 1);
    assert.ok(rest);
    assert.equal(rest.position.x, position.x);
    assert.equal(rest.position.z, position.z);
    const lifted = getLivingMatrix(organ, rest.position);
    assert.deepEqual(rest.matrix.toArray(), lifted.toArray());

    const { bottom, centre } = measureVegetable({
        growth: 1,
        matrix: rest.matrix,
        type: 'pumpkin',
    });
    assert.ok(Math.abs(bottom + (centre - bottom) * PRODUCE_SOIL_DEPTH) < 1e-6);
});

test('a zucchini at soil level lies down, its tip away from the plant', () => {
    const azimuth = 0.9;
    const organ = createFruit('zucchini', Math.PI, azimuth);
    const rest = restLivingFruit(organ, new Vector3(0.05, 0.02, 0.05), 1);
    assert.ok(rest);
    const tip = getTipDirection(rest.matrix);
    assert.ok(Math.abs(tip.y) < 0.05, `tip ${tip.y.toFixed(3)}`);
    assert.ok(
        tip.x * Math.sin(azimuth) + tip.z * Math.cos(azimuth) > 0.99,
        'the tip points the way the fruit grew out',
    );
});

test('a long fruit leans only as far as the soil makes it', () => {
    const organ = createFruit('zucchini', Math.PI);
    const support = getPlantPartSupportPoints(
        getPlantVegetableGeometry('zucchini', 'full'),
    );
    const hanging = measurePlantPartExtent(
        support,
        getLivingMatrix(organ, new Vector3()),
    );
    const lying = measurePlantPartExtent(
        support,
        new Matrix4().compose(
            new Vector3(),
            new Quaternion().setFromEuler(
                new Euler(Math.PI / 2, 0.9, 0.05, 'YXZ'),
            ),
            new Vector3(0.3, 0.3, 0.3),
        ),
    );
    // Too low to hang, high enough not to lie flat.
    const height = (-hanging.bottom - lying.bottom) / 2;
    const position = new Vector3(0, height, 0);
    const rest = restLivingFruit(organ, position, 1);
    assert.ok(rest);
    assert.equal(rest.position.y, height, 'it is not lifted');
    const tip = getTipDirection(rest.matrix);
    assert.ok(tip.y < -0.2 && tip.y > -0.98, `tip ${tip.y.toFixed(3)}`);
    const { bottom, centre } = measureVegetable({
        growth: 1,
        matrix: rest.matrix,
        type: 'zucchini',
    });
    const allowed = -(centre - bottom) * PRODUCE_SOIL_DEPTH;
    assert.ok(bottom >= allowed - 1e-6, 'it clears the soil');
    assert.ok(bottom < allowed + 0.02, 'and leans no further than that');
});

test('an artichoke bud stands tip up on the soil', () => {
    const preset = resolveInGamePlantPreset(['artichoke']);
    assert.ok(preset);
    for (const style of styles) {
        const { vegetables } = renderPlant(
            getInGamePlantDefinition(preset, false, style, 'healthy'),
            1,
            12,
            0,
        );
        assert.ok(vegetables.length > 0);
        for (const vegetable of vegetables) {
            assert.ok(getTipDirection(vegetable.matrix).y > 0.99, style);
            assert.ok(measureVegetable(vegetable).top > 0.2, style);
        }
    }
});
