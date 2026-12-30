import { dayKeyToUtcDate, timeZoneDayKey } from '@gredice/js/dates';

/**
 * The Zagreb day of an event, as 00:00 on this server's clock. The page counts,
 * compares and writes days on that clock, so its formatters take no zone.
 */
export function harvestTraceDay(value: string) {
    const day = dayKeyToUtcDate(timeZoneDayKey(value, 'Europe/Zagreb'));
    return (
        day &&
        new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())
    );
}
