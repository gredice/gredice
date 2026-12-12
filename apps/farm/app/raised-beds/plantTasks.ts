import type {
    EntityStandardized,
    RaisedBedPlantOccupancy,
} from '@gredice/storage';
import type { FarmScheduleOperation } from '../schedule/scheduleData';
import { getTaskImage } from '../schedule/scheduleEntry';
import { SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID } from '../schedule/scheduleOperationPresentation';
import { getFarmScheduleDateKey } from '../schedule/scheduleShared';
import { getScheduleTaskReturnHref } from '../schedule/scheduleTaskNavigation';
import type { PlantPreview } from './plantPresentation';

type PlantReference = {
    planting: { id: number } | null;
    legacyField: { id: number } | null;
};

export function matchesPlantOperation(
    operation: Pick<FarmScheduleOperation, 'plantingId' | 'raisedBedFieldId'>,
    plant: PlantReference,
) {
    // A selected planting may share its anchor field with a legacy crop.
    if (operation.plantingId != null)
        return operation.plantingId === plant.planting?.id;
    return (
        operation.raisedBedFieldId != null &&
        operation.raisedBedFieldId === plant.legacyField?.id
    );
}

export function isOpenOperation(
    operation: Pick<FarmScheduleOperation, 'status'>,
) {
    return operation.status === 'new' || operation.status === 'planned';
}

export function isPlannedSowing(plant: RaisedBedPlantOccupancy) {
    return (
        (plant.planting?.selectedTask?.status ??
            plant.legacyField?.plantStatus) === 'planned'
    );
}

export function getActiveBedTasks(
    operations: FarmScheduleOperation[],
    raisedBedId: number,
    definitions: EntityStandardized[],
    plants: { plant: RaisedBedPlantOccupancy; preview: PlantPreview }[],
    selectedKey?: string,
) {
    const today = getFarmScheduleDateKey(new Date());
    const sowings = plants.flatMap(({ plant, preview }) => {
        if (
            !isPlannedSowing(plant) ||
            (selectedKey && selectedKey !== preview.key)
        )
            return [];
        const id = plant.planting?.id ?? plant.legacyField?.id;
        const scheduledDate = plant.plantScheduledDate;
        const dateKey = scheduledDate
            ? getFarmScheduleDateKey(new Date(scheduledDate))
            : today;
        const href = getScheduleTaskReturnHref({
            dateKey,
            kind: plant.planting ? 'selected' : 'planting',
            taskId: id?.toString(),
        });
        if (!href) return [];
        return [
            {
                href,
                dateKey,
                scheduledDate,
                label: `Sijanje · ${preview.name}`,
                positions: preview.positionNumbers,
                imageUrl: preview.coverUrl,
                transplant: false,
            },
        ];
    });
    const jobs = operations.flatMap((operation) => {
        if (
            operation.raisedBedId !== raisedBedId ||
            !isOpenOperation(operation)
        )
            return [];
        const match = plants.find((item) =>
            matchesPlantOperation(operation, item.plant),
        );
        if (selectedKey && selectedKey !== match?.preview.key) return [];
        const dateKey = operation.scheduledDate
            ? getFarmScheduleDateKey(new Date(operation.scheduledDate))
            : today;
        const href = getScheduleTaskReturnHref({
            dateKey,
            kind: 'operation',
            taskId: operation.id.toString(),
        });
        if (!href) return [];
        const definition = definitions.find(
            (item) => item.id === operation.entityId,
        );
        return [
            {
                href,
                dateKey,
                transplant:
                    operation.entityId ===
                    SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID,
                label:
                    definition?.information?.label ??
                    definition?.information?.name ??
                    `Radnja #${operation.entityId}`,
                scheduledDate: operation.scheduledDate,
                positions: match?.preview.positionNumbers ?? [],
                imageUrl: getTaskImage(definition),
            },
        ];
    });
    return [...jobs, ...sowings].sort((a, b) =>
        a.dateKey.localeCompare(b.dateKey),
    );
}
