import { Typography } from '@gredice/ui/Typography';
import { formatTotalDuration } from './scheduleShared';
import type { ScheduleTaskSummary } from './scheduleTaskState';

export function ScheduleDaySummaryView({
    summary,
}: {
    summary: ScheduleTaskSummary;
}) {
    return (
        <section
            aria-label="Sažetak dnevnih zadataka"
            className="grid w-full grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] items-start gap-2 rounded-xl bg-muted p-3"
        >
            <SummaryItem label="Preostalo" value={summary.actionable.count} />
            <SummaryItem
                label="Čeka potvrdu"
                value={summary.pendingVerification.count}
            />
            <SummaryItem label="Potvrđeno" value={summary.completed.count} />
            {summary.actionable.durationMinutes > 0 && (
                <SummaryItem
                    label="Preostalo vrijeme"
                    value={formatTotalDuration(
                        summary.actionable.durationMinutes,
                    )}
                />
            )}
            {summary.failed.count > 0 && (
                <SummaryItem label="Neuspjelo" value={summary.failed.count} />
            )}
            {summary.blocked.count > 0 && (
                <SummaryItem label="Blokirano" value={summary.blocked.count} />
            )}
            {summary.canceled.count > 0 && (
                <SummaryItem label="Otkazano" value={summary.canceled.count} />
            )}
        </section>
    );
}

function SummaryItem({
    label,
    value,
}: {
    label: string;
    value: string | number;
}) {
    return (
        <div className="min-w-0 text-center leading-tight">
            <Typography
                level="body2"
                semiBold
                className="text-base font-bold tabular-nums"
            >
                {value}
            </Typography>
            <Typography
                level="body2"
                className="text-xs text-muted-foreground [overflow-wrap:anywhere]"
            >
                {label}
            </Typography>
        </div>
    );
}
