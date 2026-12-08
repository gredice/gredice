import { createHash } from 'node:crypto';
import type { CursorPage } from '../paginationClient';

const cursorPattern = /^[A-Za-z0-9_-]+$/;
export const maximumCursorLength = 2048;

export class InvalidCursorError extends Error {
    constructor() {
        super('Invalid pagination cursor.');
        this.name = 'InvalidCursorError';
    }
}

export function isCursor(token: string) {
    return token.length <= maximumCursorLength && cursorPattern.test(token);
}

type CursorSchema<T> = {
    safeParse(value: unknown): { success: true; data: T } | { success: false };
};

/** Cursors are continuation points only. Authorize and filter every page. */
export function cursorCodec<T>(scope: string, schema: CursorSchema<T>) {
    const scopeId = createHash('sha256').update(scope).digest('base64url');
    return {
        encode(value: T) {
            return Buffer.from(JSON.stringify([1, scopeId, value])).toString(
                'base64url',
            );
        },
        decode(token: string): T {
            if (!isCursor(token)) throw new InvalidCursorError();
            try {
                const bytes = Buffer.from(token, 'base64url');
                if (bytes.toString('base64url') !== token)
                    throw new InvalidCursorError();
                const value: unknown = JSON.parse(bytes.toString('utf8'));
                if (
                    !Array.isArray(value) ||
                    value.length !== 3 ||
                    value[0] !== 1 ||
                    value[1] !== scopeId
                )
                    throw new InvalidCursorError();
                const parsed = schema.safeParse(value[2]);
                if (parsed.success) return parsed.data;
            } catch {
                throw new InvalidCursorError();
            }
            throw new InvalidCursorError();
        },
    };
}

/** Pass at most limit + 1 eligible rows in the query's stable sort order. */
export function cursorPage<T>(
    rows: readonly T[],
    limit: number,
    encodeRow: (row: T) => string,
): CursorPage<T> {
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
        items,
        nextCursor:
            rows.length > limit && last !== undefined ? encodeRow(last) : null,
    };
}

export function readPaginationQuery(
    search: URLSearchParams,
    defaultLimit = 50,
    maxLimit = 100,
) {
    const limits = search.getAll('limit');
    const cursors = search.getAll('cursor');
    const limit = limits.length ? Number(limits[0]) : defaultLimit;
    const cursor = cursors[0];
    if (
        limits.length > 1 ||
        cursors.length > 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > maxLimit ||
        (cursor !== undefined && !isCursor(cursor))
    )
        return null;
    return { limit, cursor };
}

export const cursorDescription =
    'Continuation token from nextCursor. Omit for the first page. Keep the same filters and sort while paging.';

export function paginationSchema(
    itemSchema: object,
    metadata: Record<string, object> = {},
) {
    return {
        type: 'object' as const,
        required: ['items', 'nextCursor', ...Object.keys(metadata)],
        properties: {
            ...metadata,
            items: { type: 'array' as const, items: itemSchema },
            nextCursor: {
                type: ['string', 'null'] as const,
                description:
                    'Pass this opaque token as cursor on the next request. Null means the collection is exhausted.',
            },
        },
    };
}
