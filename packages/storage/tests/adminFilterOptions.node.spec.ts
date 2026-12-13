import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    attributeDefinitions,
    attributeValues,
    entities,
    events,
    getAdminFilterOptions,
    getAdminSunflowerEvents,
    knownEventTypes,
    users,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('admin lookup bounds name matches, resolves saved IDs, and scopes sunflower events to account membership', async (context) => {
    const db = createTestDb();
    const prefix = randomUUID();
    const accountIds = [randomUUID(), randomUUID()];
    const userIds = Array.from({ length: 28 }, () => randomUUID());
    context.after(async () => {
        await db.delete(events).where(inArray(events.aggregateId, accountIds));
        await db
            .delete(accountUsers)
            .where(inArray(accountUsers.accountId, accountIds));
        await db.delete(users).where(inArray(users.id, userIds));
        await db.delete(accounts).where(inArray(accounts.id, accountIds));
    });
    await db.insert(accounts).values(accountIds.map((id) => ({ id })));
    await db.insert(users).values(
        userIds.map((id) => ({
            id,
            role: 'user',
            userName: `${id}@example.test`,
            displayName: `Đurđa Čačić Šarić Žužul ${prefix}`,
        })),
    );
    await db.insert(accountUsers).values(
        userIds.slice(0, -1).map((userId, index) => ({
            userId,
            accountId: accountIds[index === 0 ? 1 : 0],
        })),
    );

    const query = `durda cacic saric zuzul ${prefix}`;
    const matches = await getAdminFilterOptions('user', { query });
    assert.equal(matches.length, 25);
    assert.equal(new Set(matches.map((row) => row.label)).size, 25);
    const unlisted = userIds
        .slice(0, -1)
        .find((id) => !matches.some((row) => row.value === id));
    assert.ok(unlisted);
    const saved = await getAdminFilterOptions('user', {
        ids: [unlisted, userIds[27]],
    });
    assert.deepEqual(
        saved.map((row) => row.value),
        [unlisted],
    );
    assert.equal((await getAdminFilterOptions('account', { query })).length, 2);
    assert.deepEqual(
        (
            await getAdminFilterOptions('account', {
                query: `${userIds[0]}@example.test`,
            })
        ).map((row) => row.value),
        [accountIds[1]],
    );
    assert.deepEqual(
        await getAdminFilterOptions('user', { query: `%_${prefix}` }),
        [],
    );

    const now = new Date('2026-03-29T07:15:00Z');
    await db.insert(events).values(
        accountIds.map((aggregateId) => ({
            aggregateId,
            version: 1,
            createdAt: now,
            type: knownEventTypes.accounts.earnSunflowers,
            data: { amount: 3 },
        })),
    );
    const account = { values: accountIds, excluded: false };
    const member = { values: userIds.slice(1, 3), excluded: false };
    const selected = await getAdminSunflowerEvents({
        account,
        member,
        fromDate: now,
        toDate: now,
    });
    assert.deepEqual(
        selected.map((row) => row.aggregateId),
        [accountIds[0]],
    );
    assert.equal(selected[0].account?.accountUsers.length, 26);
    const excluded = await getAdminSunflowerEvents({
        account,
        member: { ...member, excluded: true },
    });
    assert.deepEqual(
        excluded.map((row) => row.aggregateId),
        [accountIds[1]],
    );
    assert.deepEqual(
        await getAdminSunflowerEvents({
            account: { values: [accountIds[0]], excluded: true },
            member,
        }),
        [],
    );
    assert.deepEqual(
        await getAdminSunflowerEvents({
            account,
            member,
            fromDate: new Date(now.getTime() + 1),
        }),
        [],
    );
});

test('operation lookup searches directory labels without returning deleted or unrelated records', async (context) => {
    const db = createTestDb();
    const prefix = randomUUID();
    const [definition] = await db
        .insert(attributeDefinitions)
        .values({
            category: 'information',
            name: 'label',
            entityTypeName: 'operation',
            label: 'Naziv',
            dataType: 'string',
        })
        .returning();
    const inserted = await db
        .insert(entities)
        .values([
            { entityTypeName: 'operation' },
            { entityTypeName: 'operation', isDeleted: true },
            { entityTypeName: 'plant' },
        ])
        .returning();
    const ids = inserted.map((row) => row.id);
    context.after(async () => {
        await db
            .delete(attributeValues)
            .where(inArray(attributeValues.entityId, ids));
        await db.delete(entities).where(inArray(entities.id, ids));
        await db
            .delete(attributeDefinitions)
            .where(eq(attributeDefinitions.id, definition.id));
    });
    await db.insert(attributeValues).values(
        inserted.slice(0, 2).map((row) => ({
            attributeDefinitionId: definition.id,
            entityId: row.id,
            entityTypeName: 'operation',
            value: `Čišćenje ${prefix}`,
        })),
    );
    const results = await getAdminFilterOptions('operation', {
        query: `ciscenje ${prefix}`,
    });
    assert.deepEqual(
        results.map((row) => row.value),
        [String(ids[0])],
    );
    assert.deepEqual(
        await getAdminFilterOptions('operation', { ids: ids.map(String) }),
        results,
    );
});
