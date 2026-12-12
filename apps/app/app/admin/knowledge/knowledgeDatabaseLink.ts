export const databaseLabel = 'Baza podataka';
const embed =
    /^\/knowledge\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})#database(?:\?view=([\w.%~-]{1,4608}))?$/i;

export function databaseUrl(id: string, pin?: string) {
    const url = `/knowledge/${id}#database`;
    if (!pin) return url;
    // Keep parentheses and punctuation out of the Markdown link destination.
    const encoded = encodeURIComponent(pin).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16)}`,
    );
    return `${url}?view=${encoded}`;
}
export function linkedDatabase(url: string) {
    return embed.exec(url)?.[1];
}
export function databasePin(url: string) {
    const value = embed.exec(url)?.[2];
    if (!value) return;
    try {
        const id = decodeURIComponent(value);
        return id.length <= 512 ? id : undefined;
    } catch {
        return;
    }
}
