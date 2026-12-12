export const databaseLabel = 'Baza podataka';
export function databaseUrl(id: string) {
    return `/knowledge/${id}#database`;
}
export function linkedDatabase(url: string) {
    return /^\/knowledge\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})#database$/i.exec(
        url,
    )?.[1];
}
