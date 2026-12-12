import type {
    EntityStandardized,
    RaisedBedPlantingWithFields,
    SelectedRaisedBedPlantingTaskReadModel,
} from '@gredice/storage';
import type { ReactNode } from 'react';
import { CompleteSelectedPlantingModal } from './CompletePlantingModal';
import type { FarmTaskSummary } from './FarmTaskDetail';
import { FarmTaskSummaryCard } from './FarmTaskSummaryCard';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import { ScheduleTaskAgeIndicatorChip } from './ScheduleTaskAgeIndicatorChip';
import { ScheduleTaskBlockedDetails } from './ScheduleTaskBlockedDetails';
import { ScheduleTaskBlockerModal } from './ScheduleTaskBlockerModal';
import { ScheduleTaskDateChip } from './ScheduleTaskDateChip';
import { ScheduleTaskStateControl } from './ScheduleTaskStateControl';
import { ScheduleTaskStatusChip } from './ScheduleTaskStatusChip';
import {
    getAssignmentText,
    getScheduleLocation,
    getTaskImage,
} from './scheduleEntry';
import { PLANTING_TASK_DURATION_MINUTES } from './scheduleShared';
import { getSchedulePlantingTaskAssignment } from './scheduleTaskAssignment';
import {
    getScheduleTaskPresentation,
    getSelectedPlantingTaskState,
} from './scheduleTaskState';

type SelectedPlantingCardTask = Pick<
    SelectedRaisedBedPlantingTaskReadModel,
    | 'assignedUserIds'
    | 'block'
    | 'identity'
    | 'scheduledDate'
    | 'sowingLocation'
    | 'status'
>;

export type FarmScheduleSelectedPlantingTaskCardPlanting = Pick<
    RaisedBedPlantingWithFields,
    'configurationSource' | 'id'
> & {
    selectedTask: SelectedPlantingCardTask | null;
};

export function FarmScheduleSelectedPlantingTaskCard({
    label,
    physicalPositionNumbers,
    planting,
    plantSort,
    raisedBedLabel,
    userId,
    children,
    summary,
}: {
    label: string;
    physicalPositionNumbers: readonly number[];
    planting: FarmScheduleSelectedPlantingTaskCardPlanting;
    plantSort: EntityStandardized | undefined;
    raisedBedLabel: string;
    userId: string;
    children?: ReactNode;
    summary?: FarmTaskSummary;
}) {
    const task = planting.selectedTask;
    if (planting.configurationSource !== 'selected' || !task) {
        return null;
    }

    const taskState = getSelectedPlantingTaskState(task.status);
    const taskPresentation = getScheduleTaskPresentation(taskState);
    const lockedByAssignment =
        taskPresentation.showCompletionControl &&
        task.assignedUserIds.length > 0 &&
        !task.assignedUserIds.includes(userId);
    const canComplete =
        taskPresentation.showCompletionControl && !lockedByAssignment;
    const taskAnchorId = `schedule-task-selected-planting-${planting.id.toString()}`;
    const taskSummary = summary ?? {
        location: getScheduleLocation(
            raisedBedLabel,
            [...physicalPositionNumbers].sort((a, b) => a - b),
        ),
        durationMinutes: PLANTING_TASK_DURATION_MINUTES,
        assignment: getAssignmentText(
            getSchedulePlantingTaskAssignment(task, userId),
        ),
        imageUrl: getTaskImage(plantSort),
        sowingDestination:
            task.sowingLocation === 'greenhouse' ? 'Staklenik' : 'Gredica',
    };
    return (
        <article
            aria-label={label}
            id={summary ? undefined : taskAnchorId}
            tabIndex={-1}
            data-task-state={taskState}
            data-selected-planting-task-id={planting.id}
            className="min-w-0 scroll-mt-20 space-y-3 rounded-xl outline-hidden focus-visible:ring-2 focus-visible:ring-primary [&[data-schedule-task-restored]]:ring-2 [&[data-schedule-task-restored]]:ring-primary"
        >
            <FarmTaskSummaryCard label={label} summary={taskSummary} />
            <div className="flex flex-wrap items-center gap-2">
                <ScheduleTaskDateChip
                    compact
                    scheduledDate={task.scheduledDate}
                />
                <ScheduleTaskStatusChip state={taskState} />
                {taskPresentation.showAgeIndicator && (
                    <ScheduleTaskAgeIndicatorChip
                        scheduledDate={task.scheduledDate}
                    />
                )}
            </div>
            {taskState === 'blocked' ? (
                <ScheduleTaskBlockedDetails
                    blockedAt={task.block?.blockedAt}
                    imageUrls={task.block?.images}
                    note={task.block?.note}
                    reason={task.block?.reasonLabel}
                    taskKey={`selected-planting-${planting.id.toString()}`}
                />
            ) : null}
            {children}
            <ScheduleDialogFooter className="pt-0">
                <ScheduleTaskStateControl
                    action={
                        canComplete ? (
                            <CompleteSelectedPlantingModal
                                summary={taskSummary}
                                {...task.identity}
                                label={label}
                            />
                        ) : undefined
                    }
                    actionLabel="Dovrši sijanje"
                    blockerAction={
                        canComplete ? (
                            <ScheduleTaskBlockerModal
                                summary={taskSummary}
                                label={label}
                                target={task.identity}
                            />
                        ) : undefined
                    }
                    label={label}
                    layout="inline"
                    state={taskState}
                    unavailableTitle={
                        lockedByAssignment
                            ? 'Sijanje je dodijeljeno drugom korisniku.'
                            : 'Sijanje se ne može dovršiti u trenutnom stanju.'
                    }
                />
            </ScheduleDialogFooter>
        </article>
    );
}
