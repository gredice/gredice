import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildGeneratedPlantRenderData,
    generatePlantTopology,
} from '../../generators/plant/lib/generatedPlantRenderData';
import {
    calculateInGamePlantGeneration,
    getInGamePlantDefinition,
    resolveInGamePlantPreset,
} from '../../generators/plant/lib/inGamePlantPresets';
import {
    MAX_PLANT_GENERATION,
    plantTypes,
} from '../../generators/plant/lib/plant-definitions';
import { buildApproximatePlantLodSummary } from '../../generators/plant/lib/plantLodSummary';
import {
    resolveRaisedBedPlantLife,
    resolveRaisedBedPlantVisualStage,
    shouldRenderRaisedBedPlant,
} from './raisedBedPlantVisualStatus';

const sowDate = '2026-05-23T19:19:50.074Z';

test('raised-bed plants stay visible while anything is above ground, dead plants included', () => {
    for (const plantStatus of [
        'sprouted',
        'firstFlowers',
        'firstFruitSet',
        'ready',
        'harvested',
        'died',
    ]) {
        assert.equal(
            shouldRenderRaisedBedPlant({ plantSowDate: sowDate, plantStatus }),
            true,
            plantStatus ?? 'unknown status',
        );
    }
});

test('raised-bed plants stay as seed visuals when nothing came up or the plant is gone', () => {
    for (const plantStatus of [
        undefined,
        'new',
        'planned',
        'pendingVerification',
        'sowed',
        'notSprouted',
        'removed',
    ]) {
        assert.equal(
            shouldRenderRaisedBedPlant({ plantSowDate: sowDate, plantStatus }),
            false,
            plantStatus ?? 'unknown status',
        );
    }
});

test('raised-bed plants require a sow date before rendering', () => {
    assert.equal(
        shouldRenderRaisedBedPlant({ plantStatus: 'firstFlowers' }),
        false,
    );
});

const tomato = resolveInGamePlantPreset(['Rajčica']);
assert.ok(tomato);

test('sprouted plants remain vegetative even when time-based growth is mature', () => {
    const visual = resolveRaisedBedPlantVisualStage({
        generation: 12,
        plantDefinition: tomato.definition,
        plantStatus: 'sprouted',
    });

    assert.equal(visual.key, 'sprouted');
    assert.equal(visual.showFlowers, false);
    assert.equal(visual.showProduce, false);
    assert.ok(
        visual.generation <
            tomato.definition.development.reproduction.flowerStart,
    );
});

test('first-flower plants show flowers without advancing into fruit set', () => {
    const visual = resolveRaisedBedPlantVisualStage({
        generation: 12,
        plantDefinition: tomato.definition,
        plantStatus: 'firstFlowers',
    });
    const fruitStart = tomato.definition.development.reproduction.fruitStart;

    assert.equal(visual.key, 'flowering');
    assert.equal(visual.showFlowers, true);
    assert.equal(visual.showProduce, false);
    assert.ok(
        visual.generation >
            tomato.definition.development.reproduction.flowerStart,
    );
    assert.ok(fruitStart !== undefined && visual.generation < fruitStart);
});

test('first-fruit plants show early produce without rendering it mature', () => {
    const visual = resolveRaisedBedPlantVisualStage({
        generation: 12,
        plantDefinition: tomato.definition,
        plantStatus: 'firstFruitSet',
    });
    const fruitStart = tomato.definition.development.reproduction.fruitStart;

    assert.equal(visual.key, 'fruiting');
    assert.equal(visual.showProduce, true);
    assert.ok(fruitStart !== undefined && visual.generation > fruitStart);
    assert.ok(
        visual.generation <
            tomato.definition.development.phenology.maturityGeneration,
    );
});

test('ready plants render mature produce and harvested plants render none', () => {
    const ready = resolveRaisedBedPlantVisualStage({
        generation: 1,
        plantDefinition: tomato.definition,
        plantStatus: 'ready',
    });
    const harvested = resolveRaisedBedPlantVisualStage({
        generation: 12,
        plantDefinition: tomato.definition,
        plantStatus: 'harvested',
    });

    assert.equal(ready.generation, 12);
    assert.equal(ready.showProduce, true);
    assert.equal(harvested.key, 'harvested');
    assert.equal(harvested.showProduce, false);
    assert.ok(harvested.generation < ready.generation);
});

test('status-driven visuals preserve reproductive stages in approximate LODs', () => {
    const summarize = (plantStatus: string) => {
        const visual = resolveRaisedBedPlantVisualStage({
            generation: 12,
            plantDefinition: tomato.definition,
            plantStatus,
        });
        return buildApproximatePlantLodSummary({
            flowerGrowth: visual.flowerGrowth,
            fruitGrowth: visual.fruitGrowth,
            generation: visual.generation,
            plantDefinition: tomato.definition,
            seed: `status-${plantStatus}`,
            showFlowers: visual.showFlowers,
            showProduce: visual.showProduce,
        });
    };

    const sprouted = summarize('sprouted');
    const flowering = summarize('firstFlowers');
    const fruiting = summarize('firstFruitSet');
    const mature = summarize('ready');
    const harvested = summarize('harvested');

    assert.equal(sprouted.accentColor, undefined);
    assert.equal(flowering.accentColor, tomato.definition.flower.color);
    assert.notEqual(fruiting.accentColor, undefined);
    assert.notEqual(fruiting.accentColor, mature.accentColor);
    assert.notEqual(mature.accentColor, undefined);
    // The cards summarise the bed's 3D template plant. A harvested tomato is
    // cut back to a younger generation that carries neither flowers nor
    // fruit in 3D, so its cards show no dots that would vanish on zoom-in.
    assert.equal(harvested.accentColor, undefined);
});

test('status-driven visuals preserve reproductive stages in detailed plants', () => {
    const render = (plantStatus: string) => {
        const visual = resolveRaisedBedPlantVisualStage({
            generation: 12,
            plantDefinition: tomato.definition,
            plantStatus,
        });
        const topology = generatePlantTopology({
            generation: visual.generation,
            plantDefinition: tomato.definition,
            seed: `status-${plantStatus}`,
        });
        return buildGeneratedPlantRenderData({
            flowerGrowth: visual.flowerGrowth,
            fruitGrowth: visual.fruitGrowth,
            plantDefinition: tomato.definition,
            renderDetailedGeometry: true,
            showFlowers: visual.showFlowers,
            showProduce: visual.showProduce,
            topology,
        });
    };

    const sprouted = render('sprouted');
    const flowering = render('firstFlowers');
    const fruiting = render('firstFruitSet');
    const ready = render('ready');
    const harvested = render('harvested');

    assert.equal(sprouted.flowers.length, 0);
    assert.equal(sprouted.vegetables.length, 0);
    assert.ok(flowering.flowers.length > 0);
    assert.equal(flowering.vegetables.length, 0);
    assert.ok(fruiting.vegetables.length > 0);
    assert.ok(ready.vegetables.length > 0);
    assert.equal(harvested.vegetables.length, 0);
});

const currentTime = new Date('2026-09-20T10:00:00.000Z');
const plantDeadDate = '2026-07-02T08:00:00.000Z';

function deadField(livingStatuses: readonly string[]) {
    return {
        plantCycles: [
            {
                active: false,
                statusChanges: [{ status: 'ready' }, { status: 'harvested' }],
            },
            {
                active: true,
                statusChanges: [
                    { status: 'sowed' },
                    ...livingStatuses.map((status) => ({ status })),
                    { status: 'died' },
                ],
            },
        ],
        plantDeadDate,
        plantStatus: 'died',
    };
}

test('living plants grow until now with their own status', () => {
    assert.deepEqual(
        resolveRaisedBedPlantLife(
            { plantReadyDate: plantDeadDate, plantStatus: 'ready' },
            currentTime,
        ),
        { condition: 'healthy', grownUntil: currentTime, status: 'ready' },
    );
});

test('a plant that died stopped growing that day at its last living status', () => {
    for (const statuses of [
        ['sprouted'],
        ['sprouted', 'firstFlowers'],
        ['sprouted', 'firstFlowers', 'firstFruitSet'],
        ['sprouted', 'ready'],
        // Marked dead by mistake, brought back, then dead after all.
        ['sprouted', 'ready', 'died', 'sprouted'],
    ]) {
        assert.deepEqual(
            resolveRaisedBedPlantLife(deadField(statuses), currentTime),
            {
                condition: 'dead',
                grownUntil: new Date(plantDeadDate),
                status: statuses.at(-1),
            },
            statuses.join(' > '),
        );
    }
});

test('dead plants without a status history fall back to their dates', () => {
    const resolve = (
        field: Partial<Parameters<typeof resolveRaisedBedPlantLife>[0]>,
    ) =>
        resolveRaisedBedPlantLife(
            { plantStatus: 'died', ...field },
            currentTime,
        );

    assert.equal(resolve({}).status, 'sprouted');
    assert.equal(resolve({ plantReadyDate: plantDeadDate }).status, 'ready');
    // The Farm garden sends the last living status in place of the history.
    assert.equal(
        resolve({ plantLastLivingStatus: 'firstFruitSet' }).status,
        'firstFruitSet',
    );
    assert.equal(
        resolve({
            plantLastLivingStatus: 'firstFlowers',
            plantReadyDate: plantDeadDate,
        }).status,
        'firstFlowers',
    );
    // The history wins where both are known, and a status that is not a
    // living one is ignored.
    assert.equal(
        resolve({
            plantCycles: [
                { active: true, statusChanges: [{ status: 'ready' }] },
            ],
            plantLastLivingStatus: 'sprouted',
        }).status,
        'ready',
    );
    assert.equal(resolve({ plantLastLivingStatus: 'died' }).status, 'sprouted');
    assert.equal(
        resolve({ plantCycles: [{ active: true, statusChanges: [] }] }).status,
        'sprouted',
    );
    // Neither a missing nor a later date lets the plant grow past now.
    assert.equal(resolve({}).grownUntil, currentTime);
    assert.equal(
        resolve({ plantDeadDate: '2027-01-01T00:00:00.000Z' }).grownUntil,
        currentTime,
    );
});

function resolveDeadStage(
    livingStatuses: readonly string[],
    now = currentTime,
    preset = resolveInGamePlantPreset(['Rajčica']),
) {
    assert.ok(preset);
    const life = resolveRaisedBedPlantLife(deadField(livingStatuses), now);
    const plantDefinition = getInGamePlantDefinition(
        preset,
        false,
        'chunky',
        life.condition,
    );
    return resolveRaisedBedPlantVisualStage({
        generation: calculateInGamePlantGeneration({
            currentTime: life.grownUntil,
            growthMultiplier: 1,
            lifecycleWindowDays: 100,
            plantStatus: life.status,
            sowDate,
        }),
        plantDefinition,
        plantStatus: life.status,
    });
}

test('dead plants keep the size and produce of the stage they died in', () => {
    const { phenology, reproduction } = tomato.definition.development;
    const young = resolveDeadStage(['sprouted']);
    const fruiting = resolveDeadStage(['sprouted', 'firstFruitSet']);
    const ready = resolveDeadStage(['sprouted', 'ready']);

    assert.equal(young.key, 'dead');
    assert.equal(young.showProduce, false);
    assert.ok(young.generation < reproduction.flowerStart);
    assert.ok(young.generation >= phenology.maturityGeneration * 0.45);

    assert.equal(fruiting.key, 'deadWithProduce');
    assert.equal(fruiting.showProduce, true);
    assert.equal(ready.key, 'deadWithProduce');
    assert.equal(ready.generation, MAX_PLANT_GENERATION);

    for (const stage of [young, fruiting, ready]) {
        assert.equal(stage.showFlowers, false);
        assert.equal(stage.flowerGrowth, 0);
        assert.equal(stage.fruitGrowth, stage.showProduce ? 1 : 0);
    }
});

test('a dead plant does not change as time goes by', () => {
    assert.deepEqual(
        resolveDeadStage(['sprouted'], new Date('2026-07-03T00:00:00.000Z')),
        resolveDeadStage(['sprouted'], new Date('2027-07-03T00:00:00.000Z')),
    );
});

test('every supported plant that died right after sprouting leaves visible remains', () => {
    for (const definition of Object.values(plantTypes)) {
        const preset = resolveInGamePlantPreset(['Rajčica']);
        assert.ok(preset);
        const plantDefinition = getInGamePlantDefinition(
            { ...preset, definition },
            false,
            'chunky',
            'dead',
        );
        const stage = resolveRaisedBedPlantVisualStage({
            generation: 0,
            plantDefinition,
            plantStatus: 'sprouted',
        });
        const summary = buildApproximatePlantLodSummary({
            ...stage,
            plantDefinition,
            seed: definition.name,
        });

        assert.equal(stage.key, 'dead', definition.name);
        assert.ok(stage.generation > 3, definition.name);
        assert.equal(summary.hasFoliage, true, definition.name);
        assert.ok(summary.height > 0.1, definition.name);
    }
});
