import { dayKeyToUtcDate, timeZoneDayKey } from '@gredice/js/dates';

export function formText(formData: FormData, key: string) {
    const value = formData.get(key);
    return typeof value === 'string' ? value : '';
}

/**
 * Trimmed text, or `null` when the field is empty. Drizzle skips `undefined`
 * in an update, so only `null` empties a saved value.
 */
export function formOptionalText(formData: FormData, key: string) {
    const value = formText(formData, key).trim();
    return value.length > 0 ? value : null;
}

const instantPattern =
    /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/;

/**
 * An exact moment, or `null` for anything else. Text without a time zone is
 * refused, because the server would read it in its own zone.
 */
export function parseInstant(value: unknown) {
    if (typeof value !== 'string' || !instantPattern.test(value)) {
        return null;
    }

    const instant = new Date(value);
    const day = value.slice(0, 10);
    const typedDay = new Date(`${day}T00:00:00Z`);
    if (
        Number.isNaN(instant.getTime()) ||
        Number.isNaN(typedDay.getTime()) ||
        typedDay.toISOString().slice(0, 10) !== day
    ) {
        return null;
    }

    return instant;
}

/**
 * Reads a `DateTimeField`. An empty field gives `null`. A page opened before
 * this check existed still sends text without a zone, so say how to go on.
 */
export function formInstant(formData: FormData, key: string, label: string) {
    const text = formText(formData, key).trim();
    if (!text) {
        return null;
    }

    const instant = parseInstant(text);
    if (!instant) {
        throw new Error(
            `${label}: vrijeme nije ispravno. Osvježi stranicu i pokušaj ponovno.`,
        );
    }

    return instant;
}

const zagrebClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb',
    timeStyle: 'short',
});

/**
 * Reads the planned time of a task. Lists show only the day, so 00:00 is how
 * an admin says "that day". It is stored as midnight UTC, like a task planned
 * for a day in the schedule or bought by a customer, because the rules for
 * customers and automations compare UTC days.
 */
export function formTaskDate(formData: FormData, key: string, label: string) {
    const instant = formInstant(formData, key, label);
    return instant && zagrebClock.format(instant) === '00:00'
        ? dayKeyToUtcDate(timeZoneDayKey(instant, 'Europe/Zagreb'))
        : instant;
}
