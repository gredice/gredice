import { cropLeafPalette, cropStemPalette } from './cropPalette';
import type {
    PlantCondition,
    PlantDefinition,
    PlantLeafType,
} from './plant-definition-types';

/** Long, narrow leaves of grasses and alliums, which bleach to straw. */
export function isStrapLikeLeafType(type: PlantLeafType) {
    return type === 'strap' || type === 'tubular';
}

function getDeadStem(definition: PlantDefinition): PlantDefinition['stem'] {
    // Wood keeps its colour; soft stalks dry to straw with brown streaks.
    if (definition.development.axes.habit === 'woody') {
        return definition.stem;
    }
    return {
        ...definition.stem,
        color: cropStemPalette.dry,
        detailColor: cropStemPalette.dryDetail,
        detailScale: 14,
        detailStrength: 0.7,
        surface: 'bark',
    };
}

const deadPlantDefinitionCache = new WeakMap<
    PlantDefinition,
    PlantDefinition
>();
const livingPlantDefinitionByDead = new WeakMap<
    PlantDefinition,
    PlantDefinition
>();

/**
 * The dead variant of a plant definition, for a crop that failed ("Neuspjela").
 * It only changes the colours: the key, name and developmental program stay,
 * so the dead plant grows the same skeleton as the living one, and
 * `developmental/deadPlantPose.ts` lets that skeleton collapse. Every preset
 * gets the variant this way, in either style and staked or not.
 *
 * The result is cached per source definition, so the same object comes back
 * on every render and template, LOD and sprite caches stay warm.
 */
export function getDeadPlantDefinition(
    definition: PlantDefinition,
): PlantDefinition {
    if (definition.condition === 'dead') {
        return definition;
    }
    const cached = deadPlantDefinitionCache.get(definition);
    if (cached) {
        return cached;
    }

    const deadDefinition: PlantDefinition = {
        ...definition,
        condition: 'dead',
        leaf: {
            ...definition.leaf,
            color: isStrapLikeLeafType(definition.leaf.type)
                ? cropLeafPalette.dry
                : cropLeafPalette.crumpled,
        },
        stem: getDeadStem(definition),
    };
    deadPlantDefinitionCache.set(definition, deadDefinition);
    livingPlantDefinitionByDead.set(deadDefinition, definition);
    return deadDefinition;
}

/**
 * The living definition a dead variant was made from, or the definition
 * itself when it is alive. It tells how large the plant stood before it
 * died.
 */
export function getLivingPlantDefinition(
    definition: PlantDefinition,
): PlantDefinition {
    return livingPlantDefinitionByDead.get(definition) ?? definition;
}

export function applyPlantCondition(
    definition: PlantDefinition,
    condition: PlantCondition,
): PlantDefinition {
    return condition === 'dead'
        ? getDeadPlantDefinition(definition)
        : definition;
}
