import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { and, eq } from 'drizzle-orm';
import {
    AccountDeletionScopeChangedError,
    accountDeletionStartedEventType,
    acquisitionAggregateId,
    createAccount,
    createCommunityEntitySuggestion,
    createUserWithPassword,
    deleteAccountWithDependencies,
    deletionGardenVersion,
    getAccount,
    getOrCreateShoppingCart,
    getUser,
    recordAcquisitionOnce,
} from '../src';
import {
    accountUsers,
    attributeDefinitions,
    communityEditRequestChanges,
    communityEditRequests,
    entities,
    entityTypes,
    events,
    farmUsers,
    gardenPreviewBlobDeletions,
    gardenPreviews,
    gardens,
    notificationEmailLog,
    notifications,
    shoppingCarts,
    userLogins,
    users,
} from '../src/schema';
import { ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

async function fixture() {
    const db = createTestDb();
    const farmId = await ensureFarmId();
    const userId = await createUserWithPassword(
        `${randomUUID()}@example.test`,
        randomUUID(),
    );
    const user = await getUser(userId);
    assert.equal(user?.accounts.length, 1);
    const accountId = user?.accounts[0]?.accountId;
    assert.ok(accountId);
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart);
    const cartId = cart.id;

    // Check presence without including credentials in assertion output.
    async function snapshot() {
        const current = await getUser(userId);
        return {
            account: Boolean(await getAccount(accountId)),
            user: Boolean(current),
            membership:
                current?.accounts.some((m) => m.accountId === accountId) ??
                false,
            garden: Boolean(
                await db.query.gardens.findFirst({
                    where: eq(gardens.accountId, accountId),
                }),
            ),
            cart: Boolean(
                await db.query.shoppingCarts.findFirst({
                    where: eq(shoppingCarts.id, cartId),
                }),
            ),
            login: Boolean(
                await db.query.userLogins.findFirst({
                    where: eq(userLogins.userId, userId),
                }),
            ),
            started: Boolean(
                await db.query.events.findFirst({
                    where: and(
                        eq(events.aggregateId, accountId),
                        eq(events.type, accountDeletionStartedEventType),
                    ),
                }),
            ),
        };
    }
    const before = await snapshot();
    assert.deepEqual(before, {
        account: true,
        user: true,
        membership: true,
        garden: true,
        cart: true,
        login: true,
        started: false,
    });
    return { accountId, userId, farmId, db, before, snapshot };
}

async function submitTip(userId: string, context: TestContext) {
    const db = createTestDb();
    const [createdType] = await db
        .insert(entityTypes)
        .values({ name: 'plant', label: 'Biljka' })
        .onConflictDoNothing()
        .returning({ id: entityTypes.name });
    const [plant] = await db
        .insert(entities)
        .values({
            entityTypeName: 'plant',
            state: 'published',
            publishedAt: new Date(),
        })
        .returning({ id: entities.id });
    context.after(async () => {
        await db.delete(entities).where(eq(entities.id, plant.id));
        if (createdType) {
            await db
                .delete(entityTypes)
                .where(eq(entityTypes.name, createdType.id));
        }
    });
    const request = await createCommunityEntitySuggestion({
        kind: 'plantTip',
        name: 'Prorjeđivanje',
        description: 'Ostavi dovoljno razmaka među biljkama.',
        parentPlantId: plant.id,
        publicPath: '/biljke/mrkva',
        submitter: { id: userId, name: 'Vrt Test' },
    });
    assert.equal(request.status, 'pending');
    return { plantId: plant.id, requestId: request.id };
}

for (const withTip of [false, true]) {
    const scenario = withTip
        ? 'with a pending plant tip'
        : 'without a plant tip';
    test(`deleting a single-user account ${scenario} does not leave a partial deletion`, async (context) => {
        const { db, userId, accountId, before, snapshot } = await fixture();
        const tip = withTip ? await submitTip(userId, context) : undefined;
        try {
            const result = await deleteAccountWithDependencies(
                accountId,
                userId,
                false,
            );
            assert.equal(result?.deletedUser, true);
        } catch (error) {
            assert.deepEqual(
                await snapshot(),
                before,
                'A failed deletion must preserve the account, garden and ability to sign in.',
            );
            throw error;
        }
        assert.deepEqual(await snapshot(), {
            account: false,
            user: false,
            membership: false,
            garden: false,
            cart: false,
            login: false,
            started: false,
        });
        if (tip) {
            assert.equal(
                await db.query.communityEditRequests.findFirst({
                    where: eq(communityEditRequests.id, tip.requestId),
                }),
                undefined,
            );
            assert.equal(
                (
                    await db.query.entities.findFirst({
                        where: eq(entities.id, tip.plantId),
                    })
                )?.state,
                'published',
            );
        }
    });
}

test('a late constraint failure rolls back the fence, carts, login, garden, and requests together', async (context) => {
    const { db, userId, accountId, farmId, before, snapshot } = await fixture();
    const { requestId } = await submitTip(userId, context);
    const garden = await db.query.gardens.findFirst({
        columns: { id: true, name: true },
        where: eq(gardens.accountId, accountId),
    });
    assert.ok(garden);
    const version = deletionGardenVersion([garden]);
    const pathname = `garden-previews/${garden.id}/day/${randomUUID()}.webp`;
    await db.insert(gardenPreviews).values({
        gardenId: garden.id,
        pathname,
        imageUrl: `https://example.test/${pathname}`,
        byteSize: 100,
        contentType: 'image/webp',
        width: 1200,
        height: 630,
        captureRequestId: randomUUID(),
        rendererVersion: 'garden-preview-v1',
        sourceRevision: '0'.repeat(64),
        capturedAt: new Date(),
        captureRequestedAt: new Date(),
    });
    const queuedImage = () =>
        db.query.gardenPreviewBlobDeletions.findFirst({
            columns: { reason: true },
            where: eq(gardenPreviewBlobDeletions.pathname, pathname),
        });
    await assert.rejects(
        () =>
            deleteAccountWithDependencies(
                accountId,
                userId,
                false,
                deletionGardenVersion([]),
            ),
        AccountDeletionScopeChangedError,
    );
    assert.deepEqual(await snapshot(), before);
    const notificationId = randomUUID();
    await db.insert(notifications).values({
        id: notificationId,
        accountId,
        userId,
        header: 'Savjet',
        content: 'Tvoj je savjet na pregledu.',
        timestamp: new Date(),
    });
    await db.insert(notificationEmailLog).values({ notificationId, userId });
    const emailRecord = () =>
        db.query.notificationEmailLog.findFirst({
            columns: { notificationId: true },
            where: eq(notificationEmailLog.notificationId, notificationId),
        });
    // This non-cascading FK rejects DELETE users, after the login is removed.
    await db.insert(farmUsers).values({ userId, farmId });
    await assert.rejects(
        () => deleteAccountWithDependencies(accountId, userId, false, version),
        /delete from "users"/i,
    );
    assert.deepEqual(await snapshot(), before);
    assert.equal(
        (
            await db.query.communityEditRequests.findFirst({
                where: eq(communityEditRequests.id, requestId),
            })
        )?.status,
        'pending',
    );
    assert.deepEqual(await emailRecord(), { notificationId });
    assert.equal(await queuedImage(), undefined);
    assert.ok(
        await db.query.gardenPreviews.findFirst({
            where: eq(gardenPreviews.pathname, pathname),
        }),
    );
    await db.delete(farmUsers).where(eq(farmUsers.userId, userId));
    assert.deepEqual(
        await deleteAccountWithDependencies(accountId, userId, false, version),
        { deletedUser: true, previewPathnames: [pathname] },
    );
    assert.equal(await emailRecord(), undefined);
    assert.deepEqual(await queuedImage(), { reason: 'garden_deleted' });
});

test('confirmation rechecks the sole member and login scope before deleting any personal data', async (context) => {
    const { db, userId, accountId, before, snapshot } = await fixture();
    const { requestId } = await submitTip(userId, context);
    await recordAcquisitionOnce(userId, 'registered');
    const signup = () =>
        db.query.events.findFirst({
            columns: { id: true },
            where: eq(events.aggregateId, acquisitionAggregateId(userId)),
        });
    const otherAccountId = await createAccount();
    const otherUserId = randomUUID();
    await db.insert(users).values({
        id: otherUserId,
        role: 'user',
        userName: `${otherUserId}@example.test`,
    });
    await assert.rejects(
        () => deleteAccountWithDependencies(accountId, otherUserId, false),
        AccountDeletionScopeChangedError,
    );
    await db.insert(accountUsers).values({ accountId, userId: otherUserId });
    await assert.rejects(
        () => deleteAccountWithDependencies(accountId, userId, false),
        AccountDeletionScopeChangedError,
    );
    assert.deepEqual(await snapshot(), before);
    await db.delete(accountUsers).where(eq(accountUsers.userId, otherUserId));
    await assert.rejects(
        () => deleteAccountWithDependencies(accountId, userId, true),
        AccountDeletionScopeChangedError,
    );
    await db.insert(accountUsers).values({ accountId: otherAccountId, userId });
    await assert.rejects(
        () => deleteAccountWithDependencies(accountId, userId, false),
        AccountDeletionScopeChangedError,
    );
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(
        await deleteAccountWithDependencies(accountId, userId, true),
        { deletedUser: false },
    );
    assert.deepEqual(await snapshot(), {
        account: false,
        user: true,
        membership: false,
        garden: false,
        cart: false,
        login: true,
        started: false,
    });
    assert.equal(
        (await getUser(userId))?.accounts[0]?.accountId,
        otherAccountId,
    );
    assert.equal(
        (
            await db.query.communityEditRequests.findFirst({
                where: eq(communityEditRequests.id, requestId),
            })
        )?.status,
        'pending',
    );
    assert.ok(await signup());
    assert.deepEqual(
        await deleteAccountWithDependencies(otherAccountId, userId, false),
        { deletedUser: true },
    );
    assert.equal(await signup(), undefined);
    await db.delete(users).where(eq(users.id, otherUserId));
});

test('two confirmations that both promise to keep a shared login cannot erase it', async () => {
    const { db, userId, accountId } = await fixture();
    const otherAccountId = await createAccount();
    await db.insert(accountUsers).values({ accountId: otherAccountId, userId });
    const outcomes = await Promise.allSettled(
        [accountId, otherAccountId].map((id) =>
            deleteAccountWithDependencies(id, userId, true),
        ),
    );
    const successes = outcomes.filter(
        (result) => result.status === 'fulfilled',
    );
    const failures = outcomes.filter((result) => result.status === 'rejected');
    assert.equal(successes.length, 1);
    assert.deepEqual(successes[0].value, { deletedUser: false });
    assert.equal(failures.length, 1);
    assert.ok(failures[0].reason instanceof AccountDeletionScopeChangedError);
    const user = await getUser(userId);
    assert.ok(user);
    assert.equal(user.accounts.length, 1);
    assert.deepEqual(
        await deleteAccountWithDependencies(
            user.accounts[0].accountId,
            userId,
            false,
        ),
        { deletedUser: true },
    );
});

test('deleting a contributor erases submitted field edits but preserves others’ work and published content', async (context) => {
    const { db, userId, accountId } = await fixture();
    const { plantId } = await submitTip(userId, context);
    const otherUserId = randomUUID();
    await db.insert(users).values({
        id: otherUserId,
        role: 'user',
        userName: `${otherUserId}@example.test`,
    });
    const request = {
        entityTypeName: 'plant',
        entityId: plantId,
        publicPath: '/biljke/mrkva',
        status: 'applied',
    };
    const [own, reviewed] = await db
        .insert(communityEditRequests)
        .values([
            { ...request, submitterUserId: userId },
            {
                ...request,
                submitterUserId: otherUserId,
                reviewerUserId: userId,
                reviewerName: 'Vrt Test',
            },
        ])
        .returning({ id: communityEditRequests.id });
    const [definition] = await db
        .insert(attributeDefinitions)
        .values({
            category: 'information',
            name: randomUUID(),
            label: 'Opis',
            dataType: 'markdown',
            entityTypeName: 'plant',
        })
        .returning({ id: attributeDefinitions.id });
    await db.insert(communityEditRequestChanges).values({
        requestId: own.id,
        attributeDefinitionId: definition.id,
        fieldKey: 'description',
        attributePath: 'information.description',
        dataType: 'markdown',
        baseValueHash: 'hash',
    });
    await deleteAccountWithDependencies(accountId, userId, false);
    assert.equal(
        await db.query.communityEditRequestChanges.findFirst({
            where: eq(communityEditRequestChanges.requestId, own.id),
        }),
        undefined,
    );
    assert.equal(
        await db.query.communityEditRequests.findFirst({
            where: eq(communityEditRequests.id, own.id),
        }),
        undefined,
    );
    assert.deepEqual(
        await db.query.communityEditRequests.findFirst({
            columns: {
                submitterUserId: true,
                reviewerUserId: true,
                reviewerName: true,
                status: true,
            },
            where: eq(communityEditRequests.id, reviewed.id),
        }),
        {
            submitterUserId: otherUserId,
            reviewerUserId: null,
            reviewerName: null,
            status: 'applied',
        },
    );
    assert.equal(
        (await db.query.entities.findFirst({ where: eq(entities.id, plantId) }))
            ?.state,
        'published',
    );
    await db
        .delete(communityEditRequests)
        .where(eq(communityEditRequests.id, reviewed.id));
    await db.delete(users).where(eq(users.id, otherUserId));
    await db
        .delete(attributeDefinitions)
        .where(eq(attributeDefinitions.id, definition.id));
});
