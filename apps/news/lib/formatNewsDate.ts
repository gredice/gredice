export function formatNewsDate(value: string | Date | null) {
    if (!value) {
        return null;
    }

    return new Intl.DateTimeFormat('hr-HR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        // The server runs in another time zone.
        timeZone: 'Europe/Zagreb',
    }).format(new Date(value));
}
