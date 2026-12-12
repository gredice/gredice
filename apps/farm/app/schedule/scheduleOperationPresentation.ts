import type {
    EntityStandardized,
    RaisedBedPlantingWithFields,
} from '@gredice/storage';
import { getRecommendedPlantCountPerField } from './schedulePlantingPresentation';

export const SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID = 593;

type OperationPlanting = Pick<
    RaisedBedPlantingWithFields,
    'plantSortId' | 'plantCount'
> & {
    selectedTask: Pick<
        NonNullable<RaisedBedPlantingWithFields['selectedTask']>,
        'sowingLocation'
    > | null;
};

export function getScheduleOperationCrop({
    wholeBed,
    plantingId,
    planting,
    field,
}: {
    wholeBed: boolean;
    plantingId?: number | null;
    planting?: OperationPlanting;
    field?: { plantSortId?: number | null; sowingLocation?: string | null };
}) {
    // Selected plantings can share a legacy anchor with a different crop.
    if (wholeBed)
        return {
            plantSortId: undefined,
            sowingLocation: undefined,
            plantCount: undefined,
        };
    if (plantingId != null) {
        return {
            plantSortId: planting?.plantSortId,
            sowingLocation: planting?.selectedTask?.sowingLocation,
            plantCount: planting?.plantCount ?? null,
        };
    }
    return {
        plantSortId: field?.plantSortId,
        sowingLocation: field?.sowingLocation,
        plantCount: undefined,
    };
}

export function buildGreenhouseTransplantingOperationLabel({
    operationEntityId,
    operationLabel,
    plantSort,
    plantCount,
    sowingLocation,
}: {
    operationEntityId: number;
    operationLabel: string;
    plantCount?: number | null;
    plantSort: EntityStandardized | null | undefined;
    sowingLocation: string | null | undefined;
}) {
    if (
        operationEntityId !== SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID ||
        sowingLocation !== 'greenhouse' ||
        !plantSort
    ) {
        return null;
    }

    const plantName = plantSort.information?.name?.trim() || 'Nepoznata biljka';
    const count =
        plantCount === undefined
            ? getRecommendedPlantCountPerField(plantSort)
            : plantCount;
    // A selected planting's count covers every member field together.
    const target = plantCount === undefined ? 'u polje' : 'ukupno';
    const transplantInstruction = count
        ? `presaditi ${count.toString()} ${getTransplantPlantNoun(count)} ${target}`
        : 'broj biljaka za presađivanje nije zabilježen';

    return `${operationLabel}: ${plantName} · ${transplantInstruction}`;
}

function getTransplantPlantNoun(count: number) {
    if (count === 1) {
        return 'biljku';
    }
    if (count >= 2 && count <= 4) {
        return 'biljke';
    }
    return 'biljaka';
}
