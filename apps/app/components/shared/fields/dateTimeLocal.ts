/** Text for a `datetime-local` input, in the time zone of this device. */
export function toDateTimeLocalValue(value: Date | string | null | undefined) {
    if (!value) {
        return '';
    }

    const date = typeof value === 'string' ? new Date(value) : value;
    if (Number.isNaN(date.getTime())) {
        return '';
    }

    const pad = (part: number, length = 2) =>
        String(part).padStart(length, '0');
    return (
        `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}`
    );
}

/**
 * The exact moment typed on this device. Text that is no moment stays as typed,
 * so that the server refuses it instead of seeing an empty field.
 */
export function dateTimeLocalToInstant(text: string) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? text : date.toISOString();
}
