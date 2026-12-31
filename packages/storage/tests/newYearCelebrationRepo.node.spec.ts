import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import {
    accounts,
    accountUsers,
    deleteAccountWithDependencies,
    events,
    getNewYearFireworksStartedAt,
    getUser,
    knownEventTypes,
    startNewYearFireworks,
    storage,
    users,
} from '@gredice/storage';
import { and, eq } from 'drizzle-orm';
import { closeStorage } from '../src/storage';
import { createTestDb } from './testDb';

const celebrationId = 'new-year-2027';
const firstMoment = new Date('2026-12-31T19:00:00.123Z');

before(() => {
    createTestDb();
});

after(async () => {
    await closeStorage();
});

async function createPerson() {
    const accountId = randomUUID();
    const userId = randomUUID();
    await storage().insert(accounts).values({ id: accountId });
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: `new-year-${userId}@example.com`,
            role: 'user',
        });
    await storage().insert(accountUsers).values({ accountId, userId });
    return { accountId, userId };
}

function readStarts(userId: string) {
    return storage()
        .select({ data: events.data, createdAt: events.createdAt })
        .from(events)
        .where(
            and(
                eq(events.aggregateId, userId),
                eq(events.type, knownEventTypes.users.newYearFireworksStarted),
            ),
        );
}

test('simultaneous starts of one user give exactly one show', async () => {
    const person = await createPerson();
    const attemptIds = Array.from({ length: 8 }, () => randomUUID());

    const results = await Promise.all(
        attemptIds.map((attemptId, index) =>
            startNewYearFireworks({
                ...person,
                attemptId,
                celebrationId,
                now: new Date(firstMoment.getTime() + index),
            }),
        ),
    );

    const started = results.filter(({ status }) => status === 'started');
    assert.equal(started.length, 1);
    assert.equal(
        results.filter(({ status }) => status === 'already-started').length,
        7,
    );
    // Everybody hears the time of the start that won.
    assert.deepEqual(
        new Set(results.map(({ startedAt }) => startedAt.getTime())),
        new Set([started[0]?.startedAt.getTime()]),
    );
    assert.equal((await readStarts(person.userId)).length, 1);
});

test('one attempt sent many times at once starts once and replays', async () => {
    const person = await createPerson();
    const attemptId = randomUUID();

    const results = await Promise.all(
        Array.from({ length: 5 }, () =>
            startNewYearFireworks({
                ...person,
                attemptId,
                celebrationId,
                now: firstMoment,
            }),
        ),
    );

    assert.deepEqual(results.map(({ status }) => status).sort(), [
        'replayed',
        'replayed',
        'replayed',
        'replayed',
        'started',
    ]);
    assert.equal((await readStarts(person.userId)).length, 1);
});

test('replays keep the first start and a second attempt is refused', async () => {
    const person = await createPerson();
    const attemptId = randomUUID();
    const key = { celebrationId, userId: person.userId };
    assert.equal(await getNewYearFireworksStartedAt(key), null);

    const input = { ...person, attemptId, celebrationId, now: firstMoment };
    assert.deepEqual(await startNewYearFireworks(input), {
        status: 'started',
        startedAt: firstMoment,
    });
    assert.deepEqual(await readStarts(person.userId), [
        {
            data: { celebrationId, attemptId, accountId: person.accountId },
            createdAt: firstMoment,
        },
    ]);

    const later = new Date('2027-01-02T20:00:00.000Z');
    assert.deepEqual(await startNewYearFireworks({ ...input, now: later }), {
        status: 'replayed',
        startedAt: firstMoment,
    });
    assert.deepEqual(
        await startNewYearFireworks({
            ...input,
            // Another account of the same person is still the same person.
            accountId: randomUUID(),
            attemptId: randomUUID(),
            now: later,
        }),
        { status: 'already-started', startedAt: firstMoment },
    );
    assert.deepEqual(await getNewYearFireworksStartedAt(key), firstMoment);
    assert.equal((await readStarts(person.userId)).length, 1);
});

test('another user of the account and another celebration have their own show', async () => {
    const person = await createPerson();
    const other = await createPerson();
    await startNewYearFireworks({
        ...person,
        attemptId: randomUUID(),
        celebrationId,
        now: firstMoment,
    });

    assert.equal(
        await getNewYearFireworksStartedAt({
            celebrationId,
            userId: other.userId,
        }),
        null,
    );
    for (const next of [
        { userId: other.userId, celebrationId },
        { userId: person.userId, celebrationId: 'new-year-2028' },
    ]) {
        assert.equal(
            (
                await startNewYearFireworks({
                    ...next,
                    accountId: person.accountId,
                    attemptId: randomUUID(),
                })
            ).status,
            'started',
        );
    }
});

test('a start does not hold back account deletion and is deleted with the user', async () => {
    const person = await createPerson();
    await startNewYearFireworks({
        ...person,
        attemptId: randomUUID(),
        celebrationId,
        now: firstMoment,
    });

    await deleteAccountWithDependencies(person.accountId, person.userId);

    assert.equal(await getUser(person.userId), undefined);
    assert.deepEqual(await readStarts(person.userId), []);
    // A request that was still on its way must not leave a new event behind.
    await assert.rejects(
        startNewYearFireworks({
            ...person,
            attemptId: randomUUID(),
            celebrationId,
        }),
    );
    assert.deepEqual(await readStarts(person.userId), []);
});
