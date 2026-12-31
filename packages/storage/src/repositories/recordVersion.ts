import 'server-only';
import { isDeepStrictEqual } from 'node:util';
import { and, gte, lt } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

/**
 * Matches a row only while `updatedAt` is still the version the caller loaded.
 * The database can hold microseconds and a JavaScript date cannot, so the whole
 * millisecond matches. Without a version every row matches.
 */
export function matchesVersion(
    updatedAt: PgColumn,
    expectedUpdatedAt: Date | undefined,
) {
    return expectedUpdatedAt
        ? and(
              gte(updatedAt, expectedUpdatedAt),
              lt(updatedAt, new Date(expectedUpdatedAt.getTime() + 1)),
          )
        : undefined;
}

/** A write in the same millisecond must give the row a new version too. */
export function nextVersion(expectedUpdatedAt: Date | undefined) {
    return new Date(
        Math.max(Date.now(), (expectedUpdatedAt?.getTime() ?? 0) + 1),
    );
}

/** JSON columns drop `undefined` and return their keys in another order. */
function asStored(value: unknown) {
    return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/**
 * Whether an update with these values would leave the row as it is. Such an
 * update must not give the row a new version, or it refuses the next save of
 * somebody who really changes the record.
 */
export function changesNothing(values: object, row: object) {
    const stored = new Map<string, unknown>(Object.entries(row));
    return Object.entries(values).every(
        ([column, value]) =>
            value === undefined ||
            isDeepStrictEqual(asStored(value), asStored(stored.get(column))),
    );
}
