import { and, eq } from 'drizzle-orm';
import { accountUsers, gardens } from '../schema';
import type { storage } from '../storage';
import { profileBucket } from './publicUserScopes';

type Database = ReturnType<typeof storage>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

// The SQL guard grants the entire transaction access to garden_previews.
// Only the two closed repository transactions may opt in. Never register
// caller-supplied transactions, including those passed to the deletion helper.
const dedicated = new WeakSet<Database>();

export function previewTransaction<T>(
    db: Database,
    write: (tx: Transaction) => Promise<T>,
) {
    return db.transaction(
        async (tx) => {
            dedicated.add(tx);
            return write(tx);
        },
        { isolationLevel: 'read committed' },
    );
}

export type PreviewWriteScope = { buckets?: string[] };

export function previewWriteScope(
    tx: Database,
    tables: string[],
): PreviewWriteScope | undefined {
    if (
        tables.length === 1 &&
        tables[0] === 'garden_previews' &&
        dedicated.has(tx)
    )
        return {};
}

// Resolve every member, not just the first owner. The preview pending mark
// must already be held when this READ COMMITTED statement takes its snapshot.
// Later transfers and membership changes also have their own broad fences.
export async function previewProfileBuckets(tx: Database, rows: unknown) {
    if (!Array.isArray(rows)) return;
    if (!rows.length) return [];
    const gardenId = rows[0]?.gardenId;
    if (
        !Number.isSafeInteger(gardenId) ||
        rows.some((row) => row?.gardenId !== gardenId)
    )
        return;
    const maxMembers = 64;
    const members = await tx
        .select({ id: accountUsers.userId })
        .from(gardens)
        .innerJoin(accountUsers, eq(accountUsers.accountId, gardens.accountId))
        .where(
            and(
                eq(gardens.id, gardenId),
                eq(gardens.isPublic, true),
                eq(gardens.isDeleted, false),
            ),
        )
        .limit(maxMembers + 1);
    if (!members.length || members.length > maxMembers) return;
    return [...new Set(members.map(({ id }) => profileBucket(id)))];
}
