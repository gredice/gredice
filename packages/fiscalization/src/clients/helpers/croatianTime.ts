// Receipts and their messages to the tax office carry Croatian local time,
// whatever time zone the server runs in.
const croatianTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
});

/** Splits a moment into zero-padded Croatian calendar and clock values. */
export function croatianTimeParts(date: Date) {
    return Object.fromEntries(
        croatianTime
            .formatToParts(date)
            .map(({ type, value }) => [type, value]),
    );
}
