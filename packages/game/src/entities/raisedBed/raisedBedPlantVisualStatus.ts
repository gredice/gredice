import {
    getLastLivingPlantStatus,
    isLivingPlantStatus,
    type PlantCycleStatusHistoryLike,
} from '@gredice/js/plants';
import {
    MAX_PLANT_GENERATION,
    type PlantCondition,
    type PlantDefinition,
} from '../../generators/plant/lib/plant-definitions';

const deadRaisedBedPlantStatus = 'died';

const lifecycleStageInset = 0.05;
const firstStageGrowth = 0.35;
/**
 * Share of its mature growth a dead plant shows at least. The remains of a
 * plant that died right after sprouting would be too small to notice.
 */
const minimumDeadPlantGrowth = 0.45;

export type RaisedBedPlantVisualStage = {
    flowerGrowth: number;
    fruitGrowth: number;
    generation: number;
    key:
        | 'dead'
        | 'deadWithProduce'
        | 'default'
        | 'flowering'
        | 'fruiting'
        | 'harvested'
        | 'mature'
        | 'sprouted';
    showFlowers: boolean;
    showProduce: boolean;
};

function clamp(value: number, minimum: number, maximum: number) {
    return Math.min(Math.max(value, minimum), maximum);
}

function getProduceWindow(plantDefinition: PlantDefinition) {
    const { reproduction, storage } = plantDefinition.development;
    const start = storage?.birthGeneration ?? reproduction.fruitStart;
    if (start === undefined) {
        return null;
    }

    return {
        mature: storage?.matureGeneration ?? start + 2.2,
        start,
    };
}

type RaisedBedPlantVisualStageOptions = {
    generation: number;
    harvestedVisual?: boolean | null;
    plantDefinition: PlantDefinition;
    plantStatus?: string | null;
};

function resolveLivingPlantVisualStage({
    generation,
    harvestedVisual = false,
    plantDefinition,
    plantStatus,
}: RaisedBedPlantVisualStageOptions): RaisedBedPlantVisualStage {
    const { phenology, reproduction } = plantDefinition.development;
    const produceWindow = getProduceWindow(plantDefinition);

    if (harvestedVisual || plantStatus === 'harvested') {
        return {
            flowerGrowth: 0.35,
            fruitGrowth: 0.1,
            generation: Math.min(
                MAX_PLANT_GENERATION,
                Math.max(generation * 0.7, phenology.maturityGeneration * 0.7),
            ),
            key: 'harvested',
            showFlowers: true,
            showProduce: false,
        };
    }

    switch (plantStatus) {
        // Nothing tells how far a dead plant had grown: leaves only.
        case deadRaisedBedPlantStatus:
        case 'sprouted': {
            const maximumGeneration = Math.max(
                phenology.emergenceStart,
                reproduction.flowerStart - lifecycleStageInset,
            );
            return {
                flowerGrowth: 0,
                fruitGrowth: 0,
                generation: Math.min(generation, maximumGeneration),
                key: 'sprouted',
                showFlowers: false,
                showProduce: false,
            };
        }
        case 'firstFlowers': {
            const maximumGeneration = Math.max(
                reproduction.flowerStart + firstStageGrowth,
                (produceWindow?.start ?? MAX_PLANT_GENERATION) -
                    lifecycleStageInset,
            );
            return {
                flowerGrowth: 1,
                fruitGrowth: 0,
                generation: clamp(
                    generation,
                    reproduction.flowerStart + firstStageGrowth,
                    maximumGeneration,
                ),
                key: 'flowering',
                showFlowers: true,
                showProduce: false,
            };
        }
        case 'firstFruitSet': {
            const produceStart = produceWindow?.start ?? generation;
            const produceMature = produceWindow?.mature ?? generation;
            const maximumGeneration =
                produceStart +
                (produceMature - produceStart) * firstStageGrowth;
            return {
                flowerGrowth: 1,
                fruitGrowth: 1,
                generation: clamp(
                    generation,
                    Math.min(
                        produceStart + firstStageGrowth,
                        maximumGeneration,
                    ),
                    maximumGeneration,
                ),
                key: 'fruiting',
                showFlowers: true,
                showProduce: true,
            };
        }
        case 'ready':
            return {
                flowerGrowth: 1,
                fruitGrowth: 1,
                generation: MAX_PLANT_GENERATION,
                key: 'mature',
                showFlowers: true,
                showProduce: true,
            };
        default:
            return {
                flowerGrowth: 1,
                fruitGrowth: 1,
                generation,
                key: 'default',
                showFlowers: true,
                showProduce: true,
            };
    }
}

/**
 * The growth and parts to draw for a plant. A dead one, which its definition
 * tells, keeps the stage of the status it last had alive: its flowers are
 * gone and any produce it carried has withered with it.
 */
export function resolveRaisedBedPlantVisualStage(
    options: RaisedBedPlantVisualStageOptions,
): RaisedBedPlantVisualStage {
    const stage = resolveLivingPlantVisualStage(options);
    const { condition, development } = options.plantDefinition;
    if (condition !== 'dead') {
        return stage;
    }

    return {
        flowerGrowth: 0,
        fruitGrowth: stage.showProduce ? stage.fruitGrowth : 0,
        generation: Math.max(
            stage.generation,
            development.phenology.maturityGeneration * minimumDeadPlantGrowth,
        ),
        key: stage.showProduce ? 'deadWithProduce' : 'dead',
        showFlowers: false,
        showProduce: stage.showProduce,
    };
}

export function getRaisedBedPlantCondition(
    plantStatus: string | null | undefined,
): PlantCondition {
    return plantStatus === deadRaisedBedPlantStatus ? 'dead' : 'healthy';
}

/** What a field knows about the life of its plant. */
export type RaisedBedPlantLifeField = {
    plantCycles?: readonly PlantCycleStatusHistoryLike[] | null;
    plantDeadDate?: Date | string | null;
    /**
     * The last status the plant had alive, for a view that is not given the
     * status history, such as the Farm garden.
     */
    plantLastLivingStatus?: string | null;
    plantReadyDate?: Date | string | null;
    plantStatus?: string | null;
};

function getLastLivingStatus({
    plantCycles,
    plantLastLivingStatus,
    plantReadyDate,
}: RaisedBedPlantLifeField) {
    const fromHistory = getLastLivingPlantStatus(plantCycles);
    if (fromHistory) {
        return fromHistory;
    }
    if (isLivingPlantStatus(plantLastLivingStatus)) {
        return plantLastLivingStatus;
    }
    // A view with neither still carries the dates.
    return plantReadyDate ? 'ready' : 'sprouted';
}

/**
 * How the plant in a field lived: whether it is dead, until when it grew and
 * the status that decides its stage. A dead plant stopped growing the day it
 * died and stays at the last stage it had alive.
 */
export function resolveRaisedBedPlantLife(
    field: RaisedBedPlantLifeField,
    currentTime: Date,
): { condition: PlantCondition; grownUntil: Date; status?: string | null } {
    const condition = getRaisedBedPlantCondition(field.plantStatus);
    if (condition === 'healthy') {
        return {
            condition,
            grownUntil: currentTime,
            status: field.plantStatus,
        };
    }

    const diedAt = field.plantDeadDate
        ? new Date(field.plantDeadDate)
        : currentTime;
    return {
        condition,
        grownUntil: diedAt < currentTime ? diedAt : currentTime,
        status: getLastLivingStatus(field),
    };
}

/** Whether something of the plant is above ground, alive or dead. */
export function shouldRenderRaisedBedPlant({
    plantSowDate,
    plantStatus,
}: {
    plantSowDate?: string | null;
    plantStatus?: string | null;
}) {
    return Boolean(
        plantSowDate &&
            plantStatus &&
            (plantStatus === deadRaisedBedPlantStatus ||
                isLivingPlantStatus(plantStatus)),
    );
}
