export function formatAdventOpening(opensAt: string, timeZone: string) {
    return new Intl.DateTimeFormat('hr-HR', {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
    }).format(new Date(opensAt));
}
