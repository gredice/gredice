import type {
    EntityStandardized,
    RaisedBedFieldAssignableFarmUser,
} from '@gredice/storage';
import { Skeleton } from '@gredice/ui/Skeleton';
import { type ReactNode, Suspense } from 'react';
import type { FarmTaskSummary } from './FarmTaskDetail';
import { FarmTaskSummaryCard } from './FarmTaskSummaryCard';
import { PlantingAssignedUserAvatar } from './PlantingAssignedUserAvatar';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import { ScheduleTaskAgeIndicatorChip } from './ScheduleTaskAgeIndicatorChip';
import { ScheduleTaskBlockedDetails } from './ScheduleTaskBlockedDetails';
import { ScheduleTaskBlockerModal } from './ScheduleTaskBlockerModal';
import { ScheduleTaskDateChip } from './ScheduleTaskDateChip';
import { ScheduleTaskStateControl } from './ScheduleTaskStateControl';
import { ScheduleTaskStatusChip } from './ScheduleTaskStatusChip';
import type { FarmScheduleDayData } from './scheduleData';
import {
    getAssignmentText,
    getScheduleLocation,
    getTaskImage,
} from './scheduleEntry';
import { PLANTING_TASK_DURATION_MINUTES } from './scheduleShared';
import { getSchedulePlantingTaskAssignment } from './scheduleTaskAssignment';
import type { SchedulePlantingTaskIdentity } from './scheduleTaskIdentity';
import { getScheduleTaskAnchorId } from './scheduleTaskIds';
import {
    getPlantingTaskState,
    getScheduleTaskPresentation,
} from './scheduleTaskState';

type FarmSchedulePlantingField = Pick<
    FarmScheduleDayData['scheduledFields'][number],
    | 'assignedUserId'
    | 'assignedUserIds'
    | 'id'
    | 'plantScheduledDate'
    | 'plantStatus'
    | 'positionIndex'
    | 'raisedBedId'
    | 'sowingLocation'
> &
    Partial<
        Pick<
            FarmScheduleDayData['scheduledFields'][number],
            'blockedAt' | 'blockImageUrls' | 'blockNote' | 'blockReasonLabel'
        >
    >;

interface FarmSchedulePlantingTaskCardProps {
    field: FarmSchedulePlantingField;
    label: string;
    plantingIdentity: SchedulePlantingTaskIdentity | null;
    plantSort: EntityStandardized | undefined;
    userId: string;
    completionAction?: ReactNode;
    children?: ReactNode;
    summary?: FarmTaskSummary;
    assignedUserByFieldIdPromise: Promise<
        Map<number, RaisedBedFieldAssignableFarmUser>
    >;
    positionNumber?: number | null;
    raisedBedLabel?: string | null;
    selectedDateKey: string;
}

export function FarmSchedulePlantingTaskCard({
    field,
    label,
    plantingIdentity,
    plantSort,
    userId,
    completionAction,
    children,
    summary,
    assignedUserByFieldIdPromise,
    positionNumber,
    raisedBedLabel,
}: FarmSchedulePlantingTaskCardProps) {
    const taskState = getPlantingTaskState(field.plantStatus);
    if (!taskState) {
        return null;
    }

    const taskPresentation = getScheduleTaskPresentation(taskState);
    const lockedByAssignment =
        taskPresentation.showCompletionControl &&
        getSchedulePlantingTaskAssignment(field, userId) === 'other';
    const canComplete =
        taskPresentation.showCompletionControl &&
        !lockedByAssignment &&
        Boolean(plantingIdentity);
    const greenhouseSowing = field.sowingLocation === 'greenhouse';
    const taskAnchorId = getScheduleTaskAnchorId('planting', field.id);
    const taskSummary = summary ?? {
        location: getScheduleLocation(
            raisedBedLabel ?? `Gredica ${field.raisedBedId}`,
            [positionNumber ?? field.positionIndex + 1],
        ),
        durationMinutes: PLANTING_TASK_DURATION_MINUTES,
        assignment: getAssignmentText(
            getSchedulePlantingTaskAssignment(field, userId),
        ),
        imageUrl: getTaskImage(plantSort),
        sowingDestination: greenhouseSowing ? 'Staklenik' : 'Gredica',
    };
    return (
        <article
            aria-label={label}
            id={summary ? undefined : taskAnchorId}
            tabIndex={-1}
            data-task-state={taskState}
            className="min-w-0 scroll-mt-20 space-y-3 rounded-xl outline-hidden focus-visible:ring-2 focus-visible:ring-primary [&[data-schedule-task-restored]]:ring-2 [&[data-schedule-task-restored]]:ring-primary"
        >
            <FarmTaskSummaryCard label={label} summary={taskSummary} />
            <div className="flex flex-wrap items-center gap-2">
                <ScheduleTaskDateChip
                    compact
                    scheduledDate={field.plantScheduledDate}
                />
                <ScheduleTaskStatusChip state={taskState} />
                {taskPresentation.showAgeIndicator && (
                    <ScheduleTaskAgeIndicatorChip
                        scheduledDate={field.plantScheduledDate}
                    />
                )}
                {field.assignedUserId && (
                    <Suspense
                        fallback={
                            <Skeleton className="size-7 shrink-0 rounded-full" />
                        }
                    >
                        <PlantingAssignedUserAvatar
                            assignedUserByFieldIdPromise={
                                assignedUserByFieldIdPromise
                            }
                            fieldId={field.id}
                        />
                    </Suspense>
                )}
            </div>
            {taskState === 'blocked' && (
                <ScheduleTaskBlockedDetails
                    blockedAt={field.blockedAt}
                    imageUrls={field.blockImageUrls}
                    note={field.blockNote}
                    reason={field.blockReasonLabel}
                    taskKey={`planting-${field.raisedBedId}-${field.positionIndex}`}
                />
            )}
            {children}
            <ScheduleDialogFooter className="pt-0">
                <ScheduleTaskStateControl
                    action={canComplete ? completionAction : undefined}
                    actionLabel="Dovrši sijanje"
                    blockerAction={
                        canComplete && plantingIdentity ? (
                            <ScheduleTaskBlockerModal
                                summary={taskSummary}
                                label={label}
                                target={{
                                    ...plantingIdentity,
                                    kind: 'planting',
                                    positionIndex: field.positionIndex,
                                    raisedBedId: field.raisedBedId,
                                }}
                            />
                        ) : undefined
                    }
                    label={label}
                    layout="inline"
                    state={taskState}
                    unavailableTitle={
                        plantingIdentity
                            ? 'Sijanje je dodijeljeno drugom korisniku.'
                            : 'Sijanje se ne može dovršiti dok podaci zadatka nisu dostupni.'
                    }
                />
            </ScheduleDialogFooter>
        </article>
    );
}

export default FarmSchedulePlantingTaskCard;
