export type CursorPage<T> = { items: T[]; nextCursor: string | null };

export async function collectCursorPages<T>(
    getPage: (cursor?: string) => Promise<CursorPage<T>>,
) {
    const items: T[] = [];
    const visited = new Set<string>();
    let cursor: string | undefined;
    do {
        const page = await getPage(cursor);
        items.push(...page.items);
        cursor = page.nextCursor ?? undefined;
        if (cursor && visited.has(cursor))
            throw new Error('The API repeated a pagination cursor.');
        if (cursor) visited.add(cursor);
    } while (cursor);
    return items;
}
