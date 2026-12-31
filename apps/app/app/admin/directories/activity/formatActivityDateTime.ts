/** The page is drawn on the server, which may run in another time zone. */
export function formatActivityDateTime(value: Date): string {
    return new Intl.DateTimeFormat('hr-HR', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Zagreb',
    }).format(value);
}
