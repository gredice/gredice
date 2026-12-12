import { GameSeedlingIcon, GameToolsIcon } from '@gredice/ui/GameIcons';
import { Comment, Lock, MapPin, Navigate } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { FarmTaskSummary } from '../app/schedule/FarmTaskDetail';
import { ScheduleTaskOverdueChip } from '../app/schedule/ScheduleTaskAgeIndicatorChip';
import { ScheduleTaskStatusChip } from '../app/schedule/ScheduleTaskStatusChip';
import { formatMinutes } from '../app/schedule/scheduleShared';
import type { ScheduleTaskAssignment } from '../app/schedule/scheduleTaskAssignment';
import type { ScheduleTaskState } from '../app/schedule/scheduleTaskState';

export function FarmTaskRowContent({
    label,
    labelId,
    summary,
    state,
    assignment,
    overdue,
    planting,
    featured = false,
}: {
    label: string;
    labelId?: string;
    summary: FarmTaskSummary;
    state: ScheduleTaskState;
    assignment: ScheduleTaskAssignment;
    overdue: boolean;
    planting: boolean;
    featured?: boolean;
}) {
    const Icon = planting ? GameSeedlingIcon : GameToolsIcon;
    const art = featured
        ? 'size-[5.5rem] max-[359px]:size-16 min-[960px]:size-24'
        : 'size-16 max-[359px]:size-[3.25rem]';
    const duration =
        summary.durationMinutes != null && summary.durationMinutes > 0
            ? formatMinutes(summary.durationMinutes)
            : null;
    const actionable = state === 'actionable';
    return (
        <>
            {summary.imageUrl ? (
                <Image
                    alt=""
                    width={100}
                    height={100}
                    unoptimized
                    src={summary.imageUrl}
                    className={cx('shrink-0 object-contain', art)}
                />
            ) : (
                <Icon aria-hidden className={cx('shrink-0', art)} />
            )}
            <span className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                {featured && (
                    <span className="flex items-center gap-1 text-[0.8125rem] font-semibold text-primary">
                        <MapPin aria-hidden className="size-4 shrink-0" />
                        {summary.location}
                    </span>
                )}
                <span
                    id={labelId}
                    className={cx(
                        'block font-semibold leading-snug tracking-tight',
                        featured ? 'text-lg' : 'text-sm',
                    )}
                >
                    {label}
                </span>
                <span className="block text-xs text-muted-foreground">
                    {!featured && <span>{summary.location}</span>}
                    {duration && (
                        <>
                            {!featured && ' · '}
                            <span>{duration}</span>
                        </>
                    )}
                    {featured && summary.assignment && (
                        <>
                            {duration && ' · '}
                            <span>{summary.assignment}</span>
                        </>
                    )}
                    {!featured && summary.requestNote && (
                        <span className="relative ml-1 inline-flex align-middle text-primary">
                            <Comment aria-hidden className="size-3.5" />
                            <span className="sr-only">Napomena korisnika</span>
                        </span>
                    )}
                </span>
                {!featured && !actionable && (
                    <span className="block">
                        <ScheduleTaskStatusChip state={state} />
                    </span>
                )}
            </span>
            {!featured &&
                actionable &&
                (assignment === 'other' ? (
                    <Lock
                        aria-label="Dodijeljeno drugom članu tima"
                        className="size-4 shrink-0 text-muted-foreground"
                    />
                ) : overdue ? (
                    <ScheduleTaskOverdueChip compact />
                ) : assignment === 'shared' ? (
                    <span className="max-w-16 rounded-lg bg-muted px-1.5 py-1 text-center text-[0.6875rem] font-semibold leading-tight">
                        Bez dodjele
                    </span>
                ) : null)}
            <Navigate
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
            />
        </>
    );
}
