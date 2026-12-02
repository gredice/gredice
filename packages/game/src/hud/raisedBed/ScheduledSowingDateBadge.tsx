import { cx } from '@gredice/ui/utils';

function formatScheduledSowingDateLabel(
    date: Date,
    referenceDate: Date,
): string {
    const day = date.getDate();
    const sameMonthAndYear =
        date.getFullYear() === referenceDate.getFullYear() &&
        date.getMonth() === referenceDate.getMonth();

    if (sameMonthAndYear) {
        return day.toString();
    }

    return `${day}.${date.getMonth() + 1}.`;
}

export function parseScheduledSowingDateValue(
    value: Date | string | null | undefined,
) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function ScheduledSowingDateBadge({
    date,
    provisional = false,
    referenceDate = new Date(),
}: {
    date: Date;
    provisional?: boolean;
    referenceDate?: Date;
}) {
    const dateLabel = formatScheduledSowingDateLabel(date, referenceDate);
    const fullDateLabel = date.toLocaleDateString('hr-HR');
    const description = provisional
        ? `Predloženi termin: ${fullDateLabel}`
        : `Zakazano za ${fullDateLabel}`;

    return (
        <div
            aria-label={description}
            className="absolute top-3.5 left-0.5 z-1"
            data-scheduled-sowing-badge
            role="img"
            title={description}
        >
            <div
                className={cx(
                    'relative min-w-4 overflow-hidden rounded-sm border border-[#c8620a] bg-[#fefaf6] px-0.5 pt-1.5 pb-0.5 text-center text-[#3f1d00] shadow-[0_2px_0_rgb(20_10_4_/_0.25)]',
                    provisional && 'border-dashed',
                )}
            >
                <div className="absolute inset-x-0 top-0 h-1.5 bg-[#ff8a1c]" />
                <span className="block text-[11px] font-extrabold leading-none">
                    {dateLabel}
                </span>
            </div>
        </div>
    );
}
