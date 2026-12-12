import { Timer } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { FarmTodaySummary as FarmTodaySummaryData } from './farmTodayModel';
import { formatTotalDuration } from './schedule/scheduleShared';

const filters = [
    { key: 'remaining', label: 'Preostalo' },
    { key: 'assignedToMe', label: 'Moji' },
    { key: 'unassigned', label: 'Bez dodjele' },
    { key: 'overdue', label: 'Kasni' },
] as const;
export type TodayFilter = (typeof filters)[number]['key'];

function remainingTime({
    remainingDuration: { complete, minutes },
}: FarmTodaySummaryData) {
    if (!complete && minutes === 0) return '—';
    const time = formatTotalDuration(minutes);
    return complete ? time : `≥ ${time}`;
}

export function FarmTodaySummary({
    summary,
    filter,
    onChange,
    attentionCount,
}: {
    summary: FarmTodaySummaryData;
    filter: TodayFilter;
    onChange: (filter: TodayFilter) => void;
    attentionCount: number;
}) {
    return (
        <section aria-labelledby="farm-today-summary-title">
            <h2 className="sr-only" id="farm-today-summary-title">
                Sažetak današnjih zadataka
            </h2>
            <div className="grid grid-cols-4 rounded-2xl bg-muted p-1">
                {filters.map(({ key, label }) => (
                    <button
                        type="button"
                        key={key}
                        aria-pressed={filter === key}
                        onClick={() => onChange(key)}
                        className={cx(
                            'flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl font-medium text-muted-foreground hover:bg-card/60 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm md:flex-row md:gap-2',
                            key === 'overdue' &&
                                summary.overdue > 0 &&
                                'text-amber-800 dark:text-amber-300',
                        )}
                    >
                        <span className="text-[1.25rem] font-bold leading-tight tabular-nums">
                            {!summary.countsComplete && '≥ '}
                            {summary[key]}
                        </span>
                        <span className="text-[0.6875rem] tracking-tight max-[359px]:text-[0.625rem] md:text-sm">
                            {label}
                        </span>
                    </button>
                ))}
            </div>
            <div className="flex min-h-10 items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                    <Timer aria-hidden className="size-4" />
                    {remainingTime(summary)} ukupno
                </span>
                {attentionCount > 0 && (
                    <a
                        className="inline-flex min-h-11 items-center font-semibold text-primary"
                        href="#farm-today-attention"
                    >
                        Treba pažnju · {attentionCount}
                    </a>
                )}
            </div>
        </section>
    );
}
