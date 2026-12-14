import assert from 'node:assert/strict';
import test from 'node:test';
import {
    CHUNKY_BUSH_BRANCH_LENGTH_SCALE,
    CHUNKY_BUSH_FROND_RISE_SCALE,
    CHUNKY_BUSH_LEAF_SIZE_SCALE,
    CHUNKY_COMPOUND_FROND_STALK_LENGTH,
    CHUNKY_FROND_PITCH_SCALE,
    CHUNKY_FROND_STALK_LENGTH,
    CHUNKY_LEAF_SIZE_SCALE,
    CHUNKY_PETIOLE_LENGTH_SCALE,
    CHUNKY_ROSETTE_INNER_PITCH_DEGREES,
    CHUNKY_ROSETTE_INNER_SIZE_SCALE,
    getChunkyPlantDefinition,
    isChunkyBush,
} from './chunkyPlantDefinition';
import {
    getInGamePlantDefinition,
    resolveInGamePlantPreset,
} from './inGamePlantPresets';
import type { PlantDefinition } from './plant-definition-types';

function getPresetDefinitions(label: string) {
    const preset = resolveInGamePlantPreset([label]);
    assert.ok(preset, label);
    return {
        chunky: getChunkyPlantDefinition(preset.definition),
        source: preset.definition,
    };
}

test('chunky crops grow about half as many leaves, each bigger', () => {
    const { chunky, source } = getPresetDefinitions('Salata');

    assert.equal(chunky.style, 'chunky');
    assert.equal(source.style, undefined);
    assert.equal(source.development.foliage.count, 20);
    assert.equal(chunky.development.foliage.count, 11);
    assert.equal(chunky.leaf.size, source.leaf.size * CHUNKY_LEAF_SIZE_SCALE);
    assert.equal(chunky.leaf.type, source.leaf.type);
    assert.equal(chunky.height, source.height);
    assert.deepEqual(chunky.vegetable, source.vegetable);
});

test('chunky rosettes open like a head of lettuce, without stub petioles', () => {
    const { chunky, source } = getPresetDefinitions('Salata');
    const [first, last] = source.development.foliage.pitchRangeDegrees;

    // A 0.14 petiole is a round knob at the minimum stem width.
    assert.equal(chunky.development.foliage.petioleLengthScale, 0);
    assert.deepEqual(chunky.development.foliage.pitchRangeDegrees, [
        Math.max(first, last),
        CHUNKY_ROSETTE_INNER_PITCH_DEGREES,
    ]);
    assert.deepEqual(chunky.development.foliage.sizeRange, [
        source.development.foliage.sizeRange[0] *
            CHUNKY_ROSETTE_INNER_SIZE_SCALE,
        source.development.foliage.sizeRange[1],
    ]);
});

test('chunky fronds stand on a stalk and closer to upright', () => {
    const { chunky, source } = getPresetDefinitions('Mrkva');
    const [first, last] = source.development.foliage.pitchRangeDegrees;

    assert.equal(chunky.leaf.type, 'feathery');
    assert.equal(
        chunky.development.foliage.petioleLengthScale,
        source.development.foliage.petioleLengthScale +
            CHUNKY_FROND_STALK_LENGTH,
    );
    assert.deepEqual(chunky.development.foliage.pitchRangeDegrees, [
        first * CHUNKY_FROND_PITCH_SCALE,
        last * CHUNKY_FROND_PITCH_SCALE,
    ]);
    assert.deepEqual(
        chunky.development.foliage.sizeRange,
        source.development.foliage.sizeRange,
    );
});

test('chunky tomatoes grow into a narrow bush of level fronds', () => {
    const { chunky, source } = getPresetDefinitions('Rajčica');
    const [first, last] = source.development.foliage.pitchRangeDegrees;

    assert.ok(isChunkyBush(chunky));
    assert.equal(chunky.leaf.type, 'compound');
    assert.deepEqual(chunky.development.foliage.pitchRangeDegrees, [
        90 - (90 - first) * CHUNKY_BUSH_FROND_RISE_SCALE,
        90 - (90 - last) * CHUNKY_BUSH_FROND_RISE_SCALE,
    ]);
    for (const pitch of chunky.development.foliage.pitchRangeDegrees) {
        assert.ok(pitch > 60 && pitch < 90, `pitch ${pitch.toString()}`);
    }
    assert.equal(
        chunky.development.foliage.petioleLengthScale,
        source.development.foliage.petioleLengthScale +
            CHUNKY_COMPOUND_FROND_STALK_LENGTH,
    );
    assert.equal(
        chunky.leaf.size,
        source.leaf.size * CHUNKY_BUSH_LEAF_SIZE_SCALE,
    );
    // Short side branches hold the trusses among the fronds.
    assert.equal(
        chunky.development.axes.branchLengthScale,
        source.development.axes.branchLengthScale *
            CHUNKY_BUSH_BRANCH_LENGTH_SCALE,
    );
});

test('only compound fronds on one branching stem make a chunky bush', () => {
    for (const label of ['Malina', 'Mrkva', 'Kopar', 'Grašak', 'Paprika']) {
        const { source } = getPresetDefinitions(label);
        assert.equal(isChunkyBush(source), false, label);
    }
});

test('chunky broad leaves keep shorter petioles', () => {
    const { chunky, source } = getPresetDefinitions('Krastavac');

    assert.equal(chunky.leaf.type, 'palmate');
    assert.equal(
        chunky.development.foliage.petioleLengthScale,
        source.development.foliage.petioleLengthScale *
            CHUNKY_PETIOLE_LENGTH_SCALE,
    );
    assert.deepEqual(
        chunky.development.foliage.pitchRangeDegrees,
        source.development.foliage.pitchRangeDegrees,
    );
});

test('chunky herbs keep half their nodes, fruiting crops keep all', () => {
    const { chunky, source } = getPresetDefinitions('Bosiljak');

    assert.deepEqual(
        [
            source.development.axes.nodeCount,
            source.development.axes.branchCount,
            source.development.axes.branchNodeCount,
        ],
        [8, 6, 3],
    );
    assert.deepEqual(
        [
            chunky.development.axes.nodeCount,
            chunky.development.axes.branchCount,
            chunky.development.axes.branchNodeCount,
        ],
        [4, 3, 2],
    );
    // Produce hangs from the nodes, so a pepper keeps every one of them.
    for (const label of ['Paprika', 'Rajčica', 'Salata']) {
        const { chunky: crop, source: original } = getPresetDefinitions(label);
        assert.deepEqual(
            [
                crop.development.axes.nodeCount,
                crop.development.axes.branchCount,
                crop.development.axes.branchNodeCount,
            ],
            [
                original.development.axes.nodeCount,
                original.development.axes.branchCount,
                original.development.axes.branchNodeCount,
            ],
            label,
        );
    }
});

test('chunky crops keep a few leaves even when they start with few', () => {
    const preset = resolveInGamePlantPreset(['Salata']);
    assert.ok(preset);
    for (const [count, expected] of [
        [1, 1],
        [2, 2],
        [4, 3],
        [6, 3],
        [8, 4],
    ] as const) {
        const definition: PlantDefinition = {
            ...preset.definition,
            development: {
                ...preset.definition.development,
                foliage: { ...preset.definition.development.foliage, count },
            },
        };
        assert.equal(
            getChunkyPlantDefinition(definition).development.foliage.count,
            expected,
        );
    }
});

test('chunky definitions are stable per source definition', () => {
    for (const label of ['Salata', 'Rajčica', 'Mrkva']) {
        const preset = resolveInGamePlantPreset([label]);
        assert.ok(preset, label);
        for (const supported of [false, true]) {
            const chunky = getInGamePlantDefinition(
                preset,
                supported,
                'chunky',
            );
            assert.equal(
                chunky,
                getInGamePlantDefinition(preset, supported, 'chunky'),
            );
            assert.equal(getChunkyPlantDefinition(chunky), chunky);
            assert.equal(
                getInGamePlantDefinition(preset, supported, 'default'),
                getInGamePlantDefinition(preset, supported),
            );
            assert.equal(
                chunky.development.axes.mainStemHorizontalScale,
                getInGamePlantDefinition(preset, supported).development.axes
                    .mainStemHorizontalScale,
            );
        }
    }
});
