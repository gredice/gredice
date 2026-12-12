import { FarmScheduleList } from './FarmScheduleList';
import { buildOperationEntries } from './FarmScheduleOperationsSection';
import { buildPlantingEntries } from './FarmSchedulePlantingsSection';
import {
    type FarmScheduleDayData,
    type getFarmScheduleOperationsData,
    type getFarmSchedulePlantSorts,
    getFarmScheduleRaisedBedPhotoPreviewsForDay,
} from './scheduleData';
import { groupRaisedBedsForSchedule } from './scheduleShared';

interface FarmScheduleDayProps {
    accountId: string;
    dayDataPromise: Promise<FarmScheduleDayData>;
    operationsDataPromise: ReturnType<typeof getFarmScheduleOperationsData>;
    plantSortsPromise: ReturnType<typeof getFarmSchedulePlantSorts>;
    groupPriorityOperations: boolean;
    selectedDateKey: string;
    sessionIncarnation: string;
    userId: string;
}

export async function FarmScheduleDay({
    dayDataPromise,
    operationsDataPromise,
    plantSortsPromise,
    ...props
}: FarmScheduleDayProps) {
    const [dayData, operationsData, plantSorts] = await Promise.all([
        dayDataPromise,
        operationsDataPromise,
        plantSortsPromise,
    ]);
    const photos = getFarmScheduleRaisedBedPhotoPreviewsForDay(
        dayDataPromise,
    ).catch(() => new Map());
    // Resolve physical indices against every logical block, including blocks with no tasks today.
    const groups = groupRaisedBedsForSchedule(
        dayData.raisedBeds,
        dayData.raisedBeds.map((bed) => bed.id),
    );
    const groupById = new Map(
        groups.flatMap((group) =>
            group.raisedBeds.map((bed) => [bed.id, group] as const),
        ),
    );
    const farmIds = new Set(
        [
            ...dayData.raisedBeds.map((bed) => bed.farmId),
            ...dayData.scheduledOperations.map((operation) => operation.farmId),
        ].filter((farmId) => farmId !== null),
    );
    const common = {
        multipleFarms: farmIds.size > 1,
        ...props,
        dayData,
        groupById,
        photos,
        plantSortById: new Map(
            plantSorts?.map((entity) => [entity.id, entity]),
        ),
    };
    const entries = [
        ...buildPlantingEntries(common),
        ...buildOperationEntries({
            ...common,
            operationDataById: new Map(
                operationsData?.map((entity) => [entity.id, entity]),
            ),
        }),
    ];
    return <FarmScheduleList entries={entries} />;
}
