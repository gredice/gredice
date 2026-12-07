import { createHash } from 'node:crypto';
import { z } from 'zod';
import { cursorCodec, cursorPage, paginationQuery } from '../http/pagination';

export const mcpCursorSchema = paginationQuery().cursor;

export function mcpListInput(defaultLimit: number, maxLimit: number) {
    return {
        cursor: mcpCursorSchema,
        limit: z.number().int().min(1).max(maxLimit).default(defaultLimit),
    };
}

export const mcpListId = z.number().int().positive();
export const mcpTimePosition = z.object({
    id: mcpListId,
    sortAt: z.iso.datetime(),
});

export function mcpListScope(
    name: string,
    ...filter: (string | number | null)[]
) {
    return createHash('sha256')
        .update(JSON.stringify([name, ...filter]))
        .digest('base64url');
}

export function paginateMcpList<Item, Key>(
    items: Item[],
    input: { cursor?: string; limit: number },
    scope: string,
    keySchema: z.ZodType<Key>,
    getKey: (item: Item) => Key,
    compare: (a: Key, b: Key) => number,
) {
    const codec = cursorCodec(scope, keySchema);
    const after =
        input.cursor === undefined ? undefined : codec.decode(input.cursor);
    const page = items
        .map((item) => ({ item, key: getKey(item) }))
        .filter(({ key }) => after === undefined || compare(key, after) > 0)
        .sort((a, b) => compare(a.key, b.key))
        .slice(0, input.limit + 1);
    const result = cursorPage(page, input.limit, ({ key }) =>
        codec.encode(key),
    );
    return { ...result, items: result.items.map(({ item }) => item) };
}
