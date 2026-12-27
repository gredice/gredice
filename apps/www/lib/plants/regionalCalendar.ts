import {
    type CalendarRangeInput,
    normalizeRange,
} from '../../app/biljke/calendarRangePosition';
import {
    type CalendarActivity,
    calendarActivities,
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
    return key === 'sowing' && plantName === 'Češnjak'
        ? 'Sadnja češnjeva'
        : calendarActivities[key].name;
}
