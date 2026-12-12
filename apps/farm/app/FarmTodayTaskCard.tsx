import { Camera, FileText, Navigate, Warning } from '@gredice/ui/icons';
import { OperationRequestNote } from '@gredice/ui/OperationRequestNote';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import { FarmTaskRowContent } from '../components/FarmTaskRowContent';
import {
    type FarmTodayTaskActionContext,
    FarmTodayTaskActions,
} from './FarmTodayTaskActions';
import { FarmTodayTaskPhotos } from './FarmTodayTaskPhotos';
import type { getFarmTodayPhotos } from './farmTodayData';
import type { FarmTodayTask } from './farmTodayModel';
import {
    FarmTaskDetail,
    type FarmTaskSummary,
} from './schedule/FarmTaskDetail';
import { ScheduleTaskOverdueChip } from './schedule/ScheduleTaskAgeIndicatorChip';
import { ScheduleTaskDateChip } from './schedule/ScheduleTaskDateChip';
import { ScheduleTaskStatusChip } from './schedule/ScheduleTaskStatusChip';
import {
    getAssignmentText,
    getScheduleLocation,
    getScheduleLocationLabel,
} from './schedule/scheduleEntry';
import { getOperationProofLabel } from './schedule/scheduleOperationRequirements';

function renderProofRequirements(task: FarmTodayTask) {
    if (task.state === 'blocked') {
        return null;
    }

    const { images, notes } = task.proofRequirements;
    const imageLabel = getOperationProofLabel('images', images);
    const notesLabel = getOperationProofLabel('notes', notes);
    const requirementsUnknown = images === 'unknown' || notes === 'unknown';
    const visibleRequirements: ReactNode[] = [];

    if (imageLabel) {
        visibleRequirements.push(
            <span
                className="inline-flex min-w-0 items-center gap-1"
                key="images"
            >
                <Camera aria-hidden className="size-3.5 shrink-0" />
                {imageLabel}
            </span>,
        );
    }
    if (notesLabel) {
        visibleRequirements.push(
            <span
                className="inline-flex min-w-0 items-center gap-1"
                key="notes"
            >
                <FileText aria-hidden className="size-3.5 shrink-0" />
                {notesLabel}
            </span>,
        );
    }
    if (requirementsUnknown) {
        visibleRequirements.push(
            <span
                className="inline-flex min-w-0 items-center gap-1"
                key="unknown"
            >
                <Warning aria-hidden className="size-3.5 shrink-0" />
                Zahtjevi dokaza nisu dostupni
            </span>,
        );
    }
    if (visibleRequirements.length === 0) {
        return null;
    }

    return (
        <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[0.75rem] text-muted-foreground">
            {visibleRequirements}
        </div>
    );
}

function fieldNumbers(task: FarmTodayTask) {
    if (task.fieldNumbers?.length) return task.fieldNumbers;
    if (task.location.kind === 'farm' || task.location.positionNumber === null)
        return [];
    return [task.location.positionNumber];
}

function taskSummary(
    task: FarmTodayTask,
    multipleFarms: boolean,
): FarmTaskSummary {
    const { location } = task;
    const fields = fieldNumbers(task);
    const bedLabel =
        location.kind === 'farm'
            ? location.label
            : getScheduleLocationLabel(
                  multipleFarms,
                  location.farmId,
                  location.physicalId || location.raisedBedId,
              );
    const locationLabel = getScheduleLocation(
        location.kind === 'greenhouse' ? `Staklenik · ${bedLabel}` : bedLabel,
        fields,
    );
    return {
        taskId: task.key,
        location: locationLabel,
        requestNote: task.requestNote,
        imageUrl: task.imageUrl,
        durationMinutes: task.durationMinutes,
        assignment: getAssignmentText(task.assignment),
        sowingDestination:
            task.kind === 'planting'
                ? location.kind === 'greenhouse'
                    ? 'Sijanje u stakleniku'
                    : 'Sijanje izravno u gredicu'
                : undefined,
    };
}

function taskLabel(task: FarmTodayTask) {
    return task.cropName &&
        !task.label
            .toLocaleLowerCase('hr')
            .includes(task.cropName.toLocaleLowerCase('hr'))
        ? `${task.label} · ${task.cropName}`
        : task.label;
}

export function farmTodaySequenceTask(
    task: FarmTodayTask,
    multipleFarms: boolean,
) {
    return {
        id: task.key,
        locationId:
            task.location.kind === 'farm'
                ? `farm-${task.location.farmId}`
                : task.location.groupKey,
        label: taskLabel(task),
        location: taskSummary(task, multipleFarms).location,
    };
}

export function FarmTodayTaskCard({
    actionContext,
    multipleFarms,
    photos,
    emphasis = 'standard',
    task,
}: {
    actionContext?: FarmTodayTaskActionContext;
    multipleFarms: boolean;
    photos?: ReturnType<typeof getFarmTodayPhotos>;
    emphasis?: 'next' | 'standard';
    task: FarmTodayTask;
}) {
    const hero = emphasis === 'next';
    const summary = taskSummary(task, multipleFarms);
    const label = taskLabel(task);
    const actions =
        actionContext && task.state === 'actionable' ? (
            <FarmTodayTaskActions
                context={actionContext}
                task={{ ...task, label }}
                summary={summary}
            />
        ) : null;
    const status =
        task.state !== 'actionable' ? (
            <ScheduleTaskStatusChip state={task.state} />
        ) : task.overdue ? (
            <ScheduleTaskOverdueChip indicator={task.ageIndicator} />
        ) : null;
    const taskLabelId = `farm-today-task-label-${task.key}`;
    const fields = fieldNumbers(task);
    const query = new URLSearchParams();
    if (fields.length) query.set('fields', fields.join(','));
    if (task.plantingId) query.set('plantingId', String(task.plantingId));
    else if (task.plantSortId && fields.length)
        query.set('sortId', String(task.plantSortId));
    const proof = renderProofRequirements(task);
    const details = (
        <button
            type="button"
            className={cx(
                'flex w-full min-w-0 items-center gap-2 text-left [overflow-wrap:anywhere] focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring',
                hero
                    ? 'rounded-xl hover:bg-muted/50'
                    : 'px-3 py-2.5 hover:bg-muted/50 max-[359px]:px-2',
            )}
        >
            <FarmTaskRowContent
                label={label}
                labelId={taskLabelId}
                summary={summary}
                featured={hero}
                planting={task.kind === 'planting'}
                state={task.state}
                assignment={task.assignment}
                overdue={task.overdue}
            />
        </button>
    );
    return (
        <article
            aria-labelledby={taskLabelId}
            data-farm-today-task-card={task.key}
            data-task-state={task.state}
            className={cx(
                'min-w-0',
                hero &&
                    'farm-panel space-y-3 border-primary/30 p-4 max-[359px]:p-3 min-[960px]:p-5',
            )}
        >
            {hero && (
                <div className="flex min-h-6 items-center justify-between gap-2">
                    <h2 className="text-[0.6875rem] font-bold uppercase tracking-widest text-primary">
                        Sljedeći zadatak
                    </h2>
                    {status}
                </div>
            )}
            <FarmTaskDetail
                trigger={details}
                summary={summary}
                label={label}
                status={status}
                actions={actions}
            >
                {task.scheduledDate && (
                    <ScheduleTaskDateChip scheduledDate={task.scheduledDate} />
                )}
                {proof}
                {photos && task.location.kind !== 'farm' && (
                    <Suspense fallback={null}>
                        <FarmTodayTaskPhotos
                            photos={photos}
                            location={task.location}
                        />
                    </Suspense>
                )}
                {task.blocker && (
                    <div className="space-y-1 rounded-xl bg-amber-100/60 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100 [overflow-wrap:anywhere]">
                        <p className="font-semibold">
                            Prijavljeno administratorima
                        </p>
                        <p>
                            {task.blocker.reason ||
                                'Zadatak nije bilo moguće dovršiti.'}
                        </p>
                        {task.blocker.occurredAt && (
                            <time dateTime={task.blocker.occurredAt}>
                                {new Date(
                                    task.blocker.occurredAt,
                                ).toLocaleString('hr-HR', {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                    timeZone: 'Europe/Zagreb',
                                })}
                            </time>
                        )}
                    </div>
                )}
                <div className="farm-list text-sm font-medium">
                    {task.location.kind !== 'farm' && (
                        <Link
                            href={`/raised-beds/${task.location.raisedBedId}?${query}`}
                            className="flex min-h-12 items-center justify-between px-3 hover:bg-muted"
                        >
                            Otvori gredicu
                            <Navigate aria-hidden className="size-4" />
                        </Link>
                    )}
                    <Link
                        href={
                            task.kind === 'operation'
                                ? { pathname: task.href }
                                : `/plants/${task.plantSortId}`
                        }
                        className="flex min-h-12 items-center justify-between px-3 hover:bg-muted"
                    >
                        {task.kind === 'operation'
                            ? 'Otvori upute'
                            : 'Otvori biljku'}
                        <Navigate aria-hidden className="size-4" />
                    </Link>
                </div>
            </FarmTaskDetail>
            {hero && (
                <>
                    <OperationRequestNote
                        note={task.requestNote}
                        className="rounded-xl border-none bg-amber-100/60 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100"
                    />
                    {proof}
                    {actions}
                </>
            )}
        </article>
    );
}
