import {
    type CalendarRangeInput,
    normalizeRange,
} from '../../app/biljke/calendarRangePosition';
import {
    type CalendarActivity,
    calendarActivities,
    calendarActivityKeys,
    calendarMonthNames,
} from './calendarActivities';

const monthGenitives = [
    'siječnja',
    'veljače',
    'ožujka',
    'travnja',
    'svibnja',
    'lipnja',
    'srpnja',
    'kolovoza',
    'rujna',
    'listopada',
    'studenoga',
    'prosinca',
];

function formatBoundary({
    month,
    fraction,
}: {
    month: number;
    fraction: number;
}) {
    if (!fraction) return calendarMonthNames[month - 1].toLocaleLowerCase('hr');
    const part =
        fraction < 1 / 3 ? 'početak' : fraction < 2 / 3 ? 'sredina' : 'kraj';
    return `${part} ${monthGenitives[month - 1]}`;
}

/** Describe the same directory windows as the chart, without inventing exact dates. */
export function formatCalendarPeriod(
    ranges: readonly CalendarRangeInput[] | undefined,
) {
    const periods = new Set<string>();
    const windows = (ranges ?? [])
        .map(normalizeRange)
        .filter((range) => range !== null)
        .sort(
            (a, b) =>
                a.start.month - b.start.month ||
                a.start.fraction - b.start.fraction,
        );
    for (const normalized of windows) {
        const start = formatBoundary(normalized.start);
        const end = formatBoundary(normalized.end);
        periods.add(start === end ? start : `${start} – ${end}`);
    }
    return [...periods].join(', ');
}

export function calendarActivityName(plantName: string, key: CalendarActivity) {
    return key === 'sowing' && usesCloves(plantName)
        ? 'Sadnja češnjeva'
        : calendarActivities[key].name;
}

export function usesCloves(plantName: string) {
    return plantName === 'Češnjak';
}

export type PlantCalendar = Partial<
    Record<CalendarActivity, readonly CalendarRangeInput[]>
>;
export const noCalendarPeriods = 'Nema upisanih termina.';
export const calendarRegion = 'Kontinentalna Hrvatska';

/** The archive and individual entries use the same names, windows and gaps. */
export function calendarRows(
    plantName: string,
    calendar: PlantCalendar | undefined,
    activities: readonly CalendarActivity[] = calendarActivityKeys,
) {
    return activities.map((key) => {
        const ranges = calendar?.[key] ?? [];
        const label = calendarActivityName(plantName, key);
        const period = formatCalendarPeriod(ranges);
        return {
            key,
            ranges,
            period,
            description: period ? `${label} · ${period}` : '',
            shortName:
                key === 'sowing' && usesCloves(plantName)
                    ? label
                    : calendarActivities[key].shortName,
            color: calendarActivities[key].color,
        };
    });
}
