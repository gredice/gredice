import { timeZoneDayKey } from '@gredice/js/dates';
import {
    operationCanceledNotificationType,
    operationCompletedNotificationType,
} from '@gredice/js/notifications';
import { getSowingGardenOperationStatus } from '../hooks/gardenOperationStatus';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import type { GardenOperationItem } from '../hooks/useGardenOperations';
import type { SelectedRaisedBedGardenNotification } from '../raisedBedNotifications';
import { isRaisedBedFieldOccupied } from '../utils/raisedBedFields';
import { gardenOperationsTimeZone } from './gardenOperationsDayGrouping';

type CurrentBed = CurrentGarden['raisedBeds'][number];
type ReturnField = Pick<
    CurrentBed['fields'][number],
    | 'active'
    | 'id'
    | 'plantScheduledDate'
    | 'plantSortId'
    | 'plantStatus'
    | 'positionIndex'
    | 'toBeRemoved'
>;
type ReturnBed = Pick<CurrentBed, 'blockId' | 'id' | 'name' | 'status'> & {
    fields: readonly ReturnField[];
};
type ScheduledVisit = {
    kind: 'visit';
    bed: ReturnBed;
    positionIndex?: number;
    date: NonNullable<ReturnField['plantScheduledDate']>;
};

export function selectGardenReturnUpdate({
    beds,
    notifications,
    operation,
    today,
}: {
    beds: readonly ReturnBed[];
    notifications: readonly SelectedRaisedBedGardenNotification[];
    operation?: Pick<
        GardenOperationItem,
        'raisedBedId' | 'raisedBedFieldId' | 'scheduledDate'
    >;
    today: string;
}) {
    const activeBeds = beds.filter(
        (bed) => bed.status === 'active' && bed.blockId,
    );
    for (const bed of activeBeds) {
        const field = bed.fields.find(
            (field) =>
                isRaisedBedFieldOccupied(field) &&
                field.plantStatus === 'ready' &&
                !field.toBeRemoved,
        );
        if (field) {
            return { kind: 'harvest' as const, bed, field };
        }
    }

    const latestChange = notifications
        .filter(
            (notice) =>
                notice.type === operationCompletedNotificationType ||
                notice.type === operationCanceledNotificationType ||
                notice.kind !== 'text',
        )
        .sort(
            (left, right) =>
                right.timestamp.getTime() - left.timestamp.getTime(),
        )
        .map((notice) => ({
            notification: notice,
            bed: activeBeds.find((bed) => bed.id === notice.raisedBedId),
        }))
        .find((change) => change.bed !== undefined);
    if (latestChange?.bed) {
        return {
            kind: 'change' as const,
            bed: latestChange.bed,
            notification: latestChange.notification,
        };
    }

    const scheduledBed = activeBeds.find(
        (bed) => bed.id === operation?.raisedBedId,
    );
    const scheduledField = scheduledBed?.fields.find(
        (field) => field.id === operation?.raisedBedFieldId,
    );
    // scheduledAt records when the farm set the schedule. scheduledDate is
    // when the work is due.
    const scheduledDate = operation?.scheduledDate;
    const scheduledDay = timeZoneDayKey(
        scheduledDate,
        gardenOperationsTimeZone,
    );
    let visit: ScheduledVisit | null =
        scheduledBed &&
        scheduledDate &&
        scheduledDay !== 'unknown' &&
        scheduledDay >= today
            ? {
                  kind: 'visit',
                  bed: scheduledBed,
                  positionIndex: scheduledField?.positionIndex,
                  date: scheduledDate,
              }
            : null;

    for (const bed of activeBeds) {
        for (const field of bed.fields) {
            const date = field.plantScheduledDate;
            if (
                !date ||
                !isRaisedBedFieldOccupied(field) ||
                field.toBeRemoved
            ) {
                continue;
            }
            const status = getSowingGardenOperationStatus(field);
            if (status !== 'planned' && status !== 'assigned') continue;
            const day = timeZoneDayKey(date, gardenOperationsTimeZone);
            if (day === 'unknown' || day < today) continue;

            if (
                !visit ||
                new Date(date).getTime() < new Date(visit.date).getTime()
            ) {
                visit = {
                    kind: 'visit',
                    bed,
                    positionIndex: field.positionIndex,
                    date,
                };
            }
        }
    }
    return visit;
}
