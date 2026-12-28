import assert from 'node:assert/strict';
import test from 'node:test';
import { getChunkyPlantDefinition } from '../../generators/plant/lib/chunkyPlantDefinition';
import { getDeadPlantDefinition } from '../../generators/plant/lib/deadPlantDefinition';
import { getGeneratedPlantInstanceVariation } from '../../generators/plant/lib/generatedPlantTemplates';
import { plantTypes } from '../../generators/plant/lib/plant-definitions';
import { buildApproximatePlantLodSummary } from '../../generators/plant/lib/plantLodSummary';
import {
    type GeneratedPlantCardField,
    getGeneratedPlantDefinitionSignature,
    getGeneratedPlantFieldCards,
    getGeneratedPlantFieldSignatures,
} from './generatedPlantFieldCards';
import { resolveRaisedBedPlantVisualStage } from './raisedBedPlantVisualStatus';

function field(fieldKey: string, generation = 9): GeneratedPlantCardField {
    const definition = plantTypes.tomato;
    const visualStage = resolveRaisedBedPlantVisualStage({
        generation,
        plantDefinition: definition,
    });
    return {
        definition,
        fieldKey,
        instances: [0, 1].map((index) => ({
            seed: `${fieldKey}:${index}`,
            position: [index, 0, 3],
            generation: visualStage.generation,
            scale: 0.75,
        })),
        renderVariant: `tomato:free:${visualStage.key}`,
        visualStage,
    };
}

test('a changing cluster edge keeps the card inputs and instance order of the remaining field', () => {
    const left = field('left');
    const center = field('center');
    const right = field('right');
    const first = [left, center].flatMap(getGeneratedPlantFieldCards);
    const second = [center, right].flatMap(getGeneratedPlantFieldCards);

    assert.equal(first[2], second[0]);
    assert.equal(first[3], second[1]);
    assert.deepEqual(
        second.map(({ request }) => request.seed),
        ['center:0', 'center:1', 'right:0', 'right:1'],
    );
    const card = second[0];
    const { definition, ...growth } = card.request;
    const variation = getGeneratedPlantInstanceVariation('center:0');
    assert.deepEqual(card.variation, variation);
    assert.equal(card.scale, 0.75 * variation.scaleMultiplier);
    assert.deepEqual(
        card.summary,
        buildApproximatePlantLodSummary({
            plantDefinition: definition,
            ...growth,
        }),
    );
});

test('cluster and detail signatures preserve the ordered seed, generation, scale and position', () => {
    const crop = field('bed');
    const signature = getGeneratedPlantFieldSignatures(crop);
    assert.equal(getGeneratedPlantFieldSignatures(crop), signature);
    assert.equal(signature.instances, 'bed:0:9:0.75:0:0:3|bed:1:9:0.75:1:0:3');
    assert.equal(
        signature.cluster,
        `bed|${crop.definition.name}:default:healthy|${crop.renderVariant}|${signature.instances}`,
    );
    const replaced = field('bed', 3);
    assert.notEqual(
        getGeneratedPlantFieldSignatures(replaced).cluster,
        signature.cluster,
    );
    assert.equal(
        getGeneratedPlantFieldCards(replaced)[0].request.generation,
        3,
    );
    assert.equal(getGeneratedPlantFieldCards(crop)[0].request.generation, 9);
});

test('switching the plant style changes the batch signatures', () => {
    const crop = field('bed');
    const chunky: GeneratedPlantCardField = {
        ...crop,
        definition: getChunkyPlantDefinition(crop.definition),
    };

    // Both styles share the definition name, so the style must tell them
    // apart, or batch reconciliation keeps the previous style's batches.
    assert.equal(chunky.definition.name, crop.definition.name);
    assert.notEqual(
        getGeneratedPlantDefinitionSignature(chunky.definition),
        getGeneratedPlantDefinitionSignature(crop.definition),
    );
    assert.notEqual(
        getGeneratedPlantFieldSignatures(chunky).cluster,
        getGeneratedPlantFieldSignatures(crop).cluster,
    );
});

test('a plant that dies changes the batch signatures', () => {
    const crop = field('bed');
    const dead: GeneratedPlantCardField = {
        ...crop,
        definition: getDeadPlantDefinition(crop.definition),
    };

    assert.equal(dead.definition.name, crop.definition.name);
    assert.notEqual(
        getGeneratedPlantDefinitionSignature(dead.definition),
        getGeneratedPlantDefinitionSignature(crop.definition),
    );
    assert.notEqual(
        getGeneratedPlantFieldSignatures(dead).cluster,
        getGeneratedPlantFieldSignatures(crop).cluster,
    );
});
