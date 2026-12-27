import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import {
    claimPostHogErasures,
    createAccount,
    deleteAccountWithDependencies,
    finishPostHogErasure,
    getNextDueWorkAt,
    resolvePostHogPerson,
} from '../src';
import { accountUsers, farmUsers, postHogErasures, users } from '../src/schema';
import { ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

test('erasure jobs respect rollback, memberships, competing workers and expiry', async () => {
    const db = createTestDb();
    const userId = randomUUID();
    await db.insert(users).values({
        id: userId,
        userName: userId + '@example.test',
        role: 'user',
    });
    const first = await createAccount(),
        last = await createAccount();
    await db
        .insert(accountUsers)
        .values([first, last].map((accountId) => ({ userId, accountId })));
    const subjects = [first, last, userId];
    await deleteAccountWithDependencies(first, userId, true);
    const due = await getNextDueWorkAt('account-erasure');
    assert.ok(due && due.getTime() <= Date.now());
    const [before] = await claimPostHogErasures(subjects);
    assert.equal(before.distinctId, first);
    await db.insert(farmUsers).values({ farmId: await ensureFarmId(), userId });
    await assert.rejects(
        deleteAccountWithDependencies(last, userId, false),
        /delete from "users"/i,
    );
    assert.equal(
        (
            await db
                .select()
                .from(postHogErasures)
                .where(inArray(postHogErasures.distinctId, subjects))
        ).length,
        1,
    );
    await db.delete(farmUsers).where(eq(farmUsers.userId, userId));
    await deleteAccountWithDependencies(last, userId, false);
    const concurrent = (
        await Promise.all([
            claimPostHogErasures(subjects),
            claimPostHogErasures(subjects),
        ])
    ).flat();
    assert.deepEqual(
        concurrent.map((j) => j.distinctId).sort(),
        [last, userId].sort(),
    );
    await finishPostHogErasure(concurrent[0], 'complete');
    await finishPostHogErasure(concurrent[1], 'retry');
    const [reclaimed] = await claimPostHogErasures(
        [first],
        new Date(Date.now() + 130_000),
    );
    await assert.rejects(finishPostHogErasure(before, 'complete'), /Expired/);
    const person = randomUUID();
    await resolvePostHogPerson(reclaimed, person);
    await finishPostHogErasure(reclaimed, 'submitted');
    const [row] = await db
        .select()
        .from(postHogErasures)
        .where(eq(postHogErasures.id, reclaimed.id));
    assert.equal(row.personId, person);
    assert.equal(row.distinctId, null);
    assert.ok(row.submittedAt);
    assert.equal(row.claimId, null);
    assert.deepEqual(await claimPostHogErasures(subjects), []);
    const later = await claimPostHogErasures(
        subjects,
        new Date(Date.now() + 3600_000),
    );
    assert.equal(later.length, 1);
    await finishPostHogErasure(later[0], 'complete');
    await db
        .delete(postHogErasures)
        .where(eq(postHogErasures.id, reclaimed.id));
});
