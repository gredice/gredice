import { getGeneratedPlantInstanceVariation } from '../../generators/plant/lib/generatedPlantTemplates';
import type { PlantDefinition } from '../../generators/plant/lib/plant-definition-types';
import { buildApproximatePlantLodSummary } from '../../generators/plant/lib/plantLodSummary';
import type { RaisedBedGeneratedPlantBatchInstance } from './RaisedBedGeneratedPlantBatch';
import type { RaisedBedPlantVisualStage } from './raisedBedPlantVisualStatus';

export type GeneratedPlantCardField = {
    readonly definition: PlantDefinition;
    readonly fieldKey: string;
    readonly instances: readonly RaisedBedGeneratedPlantBatchInstance[];
    readonly renderVariant: string;
    readonly visualStage: RaisedBedPlantVisualStage;
};

// Generated fields are immutable across camera moves. Replacement fields get
// fresh entries even when the new crop occupies the same bed and field key.
const signatures = new WeakMap<
    GeneratedPlantCardField,
    { cluster: string; instances: string }
>();

/**
 * A plant definition's part of a batch signature. Plant styles and the dead
 * variant share the definition name, so both are included: a plant that dies
 * or changes its style must replace the batches and cards drawn from the
 * previous definition.
 */
export function getGeneratedPlantDefinitionSignature(
    definition: PlantDefinition,
) {
    return `${definition.name}:${definition.style ?? 'default'}:${definition.condition ?? 'healthy'}`;
}

export function getGeneratedPlantFieldSignatures(
    field: GeneratedPlantCardField,
) {
    const cached = signatures.get(field);
    if (cached) return cached;

    const parts = field.instances.map(({ seed, generation, scale, position }) =>
        [seed, generation, scale, ...position].join(':'),
    );
    const result = {
        cluster: [
            field.fieldKey,
            getGeneratedPlantDefinitionSignature(field.definition),
            field.renderVariant,
            ...parts,
        ].join('|'),
        instances: parts.join('|'),
    };
    signatures.set(field, result);
    return result;
}

function buildFieldCards(field: GeneratedPlantCardField) {
    const { definition, visualStage } = field;
    const { flowerGrowth, fruitGrowth, showFlowers, showProduce } = visualStage;
    return field.instances.map(({ seed, generation, position, scale }) => {
        const variation = getGeneratedPlantInstanceVariation(seed);
        const growth = {
            seed,
            generation,
            flowerGrowth,
            fruitGrowth,
            showFlowers,
            showProduce,
        };
        return {
            request: { definition, ...growth },
            variation,
            position,
            scale: scale * variation.scaleMultiplier,
            summary: buildApproximatePlantLodSummary({
                plantDefinition: definition,
                ...growth,
            }),
        };
    });
}

// Only fields that actually enter a far or mid batch need card data.
const cards = new WeakMap<
    GeneratedPlantCardField,
    ReturnType<typeof buildFieldCards>
>();

export function getGeneratedPlantFieldCards(field: GeneratedPlantCardField) {
    const cached = cards.get(field);
    if (cached) return cached;
    const sources = buildFieldCards(field);
    cards.set(field, sources);
    return sources;
}
