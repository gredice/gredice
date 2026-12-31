import 'server-only';
import { and, asc, eq, sql } from 'drizzle-orm';
import { events, users } from '../schema';
import { storage } from '../storage';
import { createEvent, knownEvents, knownEventTypes } from './events';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

type NewYearFireworksKey = { celebrationId: string; userId: string };

export type NewYearFireworksStartResult = {
    /**
     * `started` is the one real start, `replayed` the same attempt sent again
     * and `already-started` another attempt after it.
     */
    status: 'started' | 'replayed' | 'already-started';
    startedAt: Date;
};

async function findNewYearFireworksStart(
    { celebrationId, userId }: NewYearFireworksKey,
    db: DatabaseClient,
) {
    const starts = await db
        .select({
            attemptId: sql<string | null>`${events.data}->>'attemptId'`,
            startedAt: events.createdAt,
        })
        .from(events)
        .where(
            and(
                eq(events.aggregateId, userId),
                eq(events.type, knownEventTypes.users.newYearFireworksStarted),
                eq(
                    sql<string>`${events.data}->>'celebrationId'`,
                    celebrationId,
                ),
            ),
        )
        .orderBy(asc(events.id))
        .limit(1);
    return starts.at(0);
}

/** When this person started their one fireworks show, or `null`. */
export async function getNewYearFireworksStartedAt(
    key: NewYearFireworksKey,
    db: DatabaseClient = storage(),
) {
    return (await findNewYearFireworksStart(key, db))?.startedAt ?? null;
}

/**
 * Uses up the one fireworks show a person has in a celebration. Sending the
 * same `attemptId` again, for example after a lost response, returns the saved
 * start.
 */
export async function startNewYearFireworks({
    accountId,
    attemptId,
    celebrationId,
    now = new Date(),
    userId,
}: NewYearFireworksKey & {
    accountId: string;
    attemptId: string;
    now?: Date;
}): Promise<NewYearFireworksStartResult> {
    return storage().transaction(async (tx) => {
        // Events have no unique key, so look for an earlier start only after
        // the lock is held.
        await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${`new-year-fireworks:${celebrationId}:${userId}`}));`,
        );
        const existing = await findNewYearFireworksStart(
            { celebrationId, userId },
            tx,
        );
        if (existing) {
            return {
                status:
                    existing.attemptId === attemptId
                        ? 'replayed'
                        : 'already-started',
                startedAt: existing.startedAt,
            };
        }

        // Account deletion locks this row before it removes the user's events.
        // Without this lock a start could outlive the deleted user.
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .for('key share');
        if (!user) {
            throw new Error('The user no longer exists.');
        }

        const event = await createEvent(
            {
                ...knownEvents.users.newYearFireworksStartedV1(userId, {
                    celebrationId,
                    attemptId,
                    accountId,
                }),
                createdAt: now,
            },
            tx,
        );
        return { status: 'started', startedAt: event.createdAt };
    });
}
