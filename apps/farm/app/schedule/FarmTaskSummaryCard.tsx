import { GameSeedlingIcon, GameToolsIcon } from '@gredice/ui/GameIcons';
import { MapPin, Sprout } from '@gredice/ui/icons';
import { OperationRequestNote } from '@gredice/ui/OperationRequestNote';
import Image from 'next/image';
import type { FarmTaskSummary } from './FarmTaskDetail';
import { formatMinutes } from './scheduleShared';

export function FarmTaskSummaryCard({
    label,
    summary,
}: {
    label: string;
    summary?: FarmTaskSummary;
}) {
    const Icon = summary?.sowingDestination ? GameSeedlingIcon : GameToolsIcon;
    const duration = summary?.durationMinutes
        ? formatMinutes(summary.durationMinutes)
        : null;
    return (
        <div className="farm-panel space-y-3 p-3 [overflow-wrap:anywhere]">
            <div className="flex items-center gap-3">
                {summary?.imageUrl ? (
                    <Image
                        src={summary.imageUrl}
                        width={68}
                        height={68}
                        className="size-16 shrink-0 object-contain"
                        alt=""
                        unoptimized
                    />
                ) : summary ? (
                    <Icon className="size-16 shrink-0" aria-hidden />
                ) : null}
                <div className="min-w-0 space-y-1">
                    {summary?.location && (
                        <p className="flex items-center gap-1 text-[0.8125rem] font-semibold text-primary">
                            <MapPin className="size-4 shrink-0" aria-hidden />
                            {summary.location}
                        </p>
                    )}
                    <p className="text-[1.125rem] font-semibold leading-tight tracking-tight">
                        {label}
                    </p>
                    {(duration || summary?.assignment) && (
                        <p className="text-xs text-muted-foreground">
                            {duration && <span>{duration}</span>}
                            {duration && summary?.assignment && ' · '}
                            {summary?.assignment && (
                                <span>{summary.assignment}</span>
                            )}
                        </p>
                    )}
                </div>
            </div>
            <OperationRequestNote
                note={summary?.requestNote}
                className="rounded-xl border-none bg-amber-100/60 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100"
            />
            {summary?.sowingDestination && (
                <p className="flex items-center gap-2 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">
                    <Sprout className="size-4 shrink-0" aria-hidden />
                    {summary.sowingDestination}
                </p>
            )}
        </div>
    );
}
