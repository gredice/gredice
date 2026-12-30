import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { signalDueWork } from '../dueWork';
import { postHogErasures } from '../schema/accountErasureSchema';
import { storage } from '../storage';
import type { AccountDeletionFenceTransaction } from './accountDeletionFenceRepo';

export type ErasureJob = typeof postHogErasures.$inferSelect;

// Only IDs derived from memberships locked in the deletion transaction may
// enter this queue. Never identify a person by a potentially reused address.
export async function queuePostHogErasures(
    db: AccountDeletionFenceTransaction,
    distinctIds: string[],
) {
    await db
        .insert(postHogErasures)
        .values(distinctIds.map((distinctId) => ({ distinctId })))
        .onConflictDoNothing();
    // Published after commit. Only the time of the next check goes to Redis.
    await signalDueWork('account-erasure');
}

export async function claimPostHogErasures(
    distinctIds?: string[],
    now = new Date(),
) {
    const jobs = postHogErasures;
    return storage().transaction(async (db) => {
        const due = await db
            .select({ id: jobs.id })
            .from(jobs)
            .where(
                and(
                    lte(jobs.dueAt, now),
                    distinctIds && inArray(jobs.distinctId, distinctIds),
                ),
            )
            .orderBy(asc(jobs.dueAt))
            .limit(12)
            .for('update', { skipLocked: true });
        if (!due.length) return [];
        return db
            .update(jobs)
            .set({
                claimId: randomUUID(),
                dueAt: new Date(now.getTime() + 120_000),
                attempts: sql`${jobs.attempts} + 1`,
            })
            .where(
                inArray(
                    jobs.id,
                    due.map(({ id }) => id),
                ),
            )
            .returning();
    });
}

function held(job: ErasureJob) {
    if (!job.claimId) throw new Error('Unclaimed privacy job');
    return and(
        eq(postHogErasures.id, job.id),
        eq(postHogErasures.claimId, job.claimId),
    );
}

// Checkpoint before sending a destructive request. If the worker exits after
// submission, the provider UUID still lets the next claim check its status.
export async function resolvePostHogPerson(job: ErasureJob, personId: string) {
    const [row] = await storage()
        .update(postHogErasures)
        .set({ personId })
        .where(held(job))
        .returning({ id: postHogErasures.id });
    if (!row) throw new Error('Expired privacy claim');
}

export async function finishPostHogErasure(
    job: ErasureJob,
    outcome: 'complete' | 'submitted' | 'retry' | 'recheck',
) {
    const jobs = postHogErasures;
    const rows =
        outcome === 'complete'
            ? await storage()
                  .delete(jobs)
                  .where(held(job))
                  .returning({ id: jobs.id })
            : await storage()
                  .update(jobs)
                  .set({
                      distinctId: outcome === 'submitted' ? null : undefined,
                      submittedAt:
                          outcome === 'submitted'
                              ? (job.submittedAt ?? new Date())
                              : undefined,
                      claimId: null,
                      dueAt: new Date(
                          Date.now() +
                              (outcome === 'recheck'
                                  ? 2
                                  : Math.min(
                                        360,
                                        5 * 2 ** Math.min(job.attempts - 1, 7),
                                    )) *
                                  60_000,
                      ),
                  })
                  .where(held(job))
                  .returning({ id: jobs.id });
    if (rows.length !== 1) throw new Error('Expired privacy claim');
}
