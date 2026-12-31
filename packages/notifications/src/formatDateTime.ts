const dayInMilliseconds = 24 * 60 * 60 * 1000;

/** The server's own clock can be in another zone than the farm. */
export function formatDateTime(value?: Date | string | null) {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    // A task planned for a day without a time is stored as midnight UTC.
    const hasTime = date.getTime() % dayInMilliseconds !== 0;
    return new Intl.DateTimeFormat('hr-HR', {
        dateStyle: 'medium',
        timeStyle: hasTime ? 'short' : undefined,
        timeZone: 'Europe/Zagreb',
    }).format(date);
}
