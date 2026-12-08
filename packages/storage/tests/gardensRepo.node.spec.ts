import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { userIdToPublicId } from '@gredice/js/publicId';
import {
    accountHasActiveRaisedBed,
    accountUsers,
    bustGrediceCached,
    CannotLikeOwnGardenError,
    countActiveRaisedBedsForGarden,
    countRaisedBedsByAccount,
    createAccount,
    createDefaultGardenForAccount,
    createEvent,
    createGardenBlock,
    createGardenStack,
    createOperation,
    deleteGarden,
    deleteGardenBlock,
    deleteGardenIfNoActiveRaisedBeds,
    deleteGardenStack,
    deleteRaisedBed,
    getAccountGardens,
    getAccountGardensMetadata,
    getAllEvents,
    getAllRaisedBedsFiltered,
    getEvents,
    getGarden,
    getGardenBlock,
    getGardenBlocks,
    getGardenLikeCounts,
    getGardenPreview,
    getGardenStack,
    getGardenStacks,
    getGardens,
    getOwnedGardenOperationTargets,
    getPublicGarden,
    getPublicGardenSitemapSources,
    getPublicGardens,
    getPublicGardensPage,
    getRaisedBedFieldsWithEvents,
    getRaisedBedFieldsWithEventsForBeds,
    getRaisedBedMetadataByIds,
    getRaisedBeds,
    getUserLikedGardenIds,
    grediceCacheKeys,
    knownEvents,
    knownEventTypes,
    listUserGardenLikes,
    PublicGardenLikeTargetNotFoundError,
    RAISED_BED_PHOTO_OPERATION_ID,
    removeGardenPreview,
    replaceGardenPreview,
    setGardenLike,
    storage,
    updateGarden,
    updateGardenBlock,
    updateGardenStack,
    updateRaisedBed,
    upsertRaisedBedField,
    users,
} from '@gredice/storage';
import { and, eq, sql } from 'drizzle-orm';
import {
    gardenBlocks,
    gardenStacks,
    gardens,
    raisedBedFields,
    raisedBeds as raisedBedsTable,
} from '../src/schema';
import {
    createTestBlock,
    createTestGarden,
    createTestRaisedBed,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

async function createTestUser({
    avatarUrl,
    displayName,
}: {
    avatarUrl?: string;
    displayName?: string;
} = {}) {
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: `${userId}@example.com`,
            avatarUrl,
            displayName,
            role: 'user',
        });
    return userId;
}

test('can create and retrieve a garden', async () => {
    createTestDb();

    const accountId = await createAccount();
    const farmId = await ensureFarmId();

    // Insert a garden
    const gardenId = await createTestGarden({
        name: 'Test Garden',
        accountId,
        farmId,
    });
    const gardens = await getGardens();
    assert.ok(Array.isArray(gardens));
    const createdGarden = gardens.find((g) => g.id === gardenId);
    assert.ok(createdGarden, 'Garden should be created');
    assert.strictEqual(
        createdGarden?.name,
        'Test Garden',
        'Garden name should match',
    );
    assert.strictEqual(
        createdGarden?.accountId,
        accountId,
        'Garden accountId should match',
    );
    assert.strictEqual(
        createdGarden?.farmId,
        farmId,
        'Garden farmId should match',
    );
});

test('getGardens returns all gardens', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    await createTestGarden({ accountId, farmId });
    const gardens = await getGardens();
    assert.ok(Array.isArray(gardens));
    assert.ok(gardens.length > 0);
});

test('garden operation targets contain only owned, non-deleted beds and fields', async () => {
    createTestDb();
    const accountId = await createAccount();
    const otherAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const otherGardenId = await createTestGarden({
        accountId: otherAccountId,
        farmId,
    });
    const blockId = await createTestBlock(gardenId, 'Test raised bed');
    const bedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const deletedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        blockId,
    );
    await storage()
        .update(raisedBedsTable)
        .set({ name: 'Sjetva', status: 'active' })
        .where(eq(raisedBedsTable.id, bedId));
    await storage()
        .update(raisedBedsTable)
        .set({ isDeleted: true })
        .where(eq(raisedBedsTable.id, deletedBedId));
    const [field] = await storage()
        .insert(raisedBedFields)
        .values([
            { raisedBedId: bedId, positionIndex: 4 },
            { raisedBedId: bedId, positionIndex: 7, isDeleted: true },
            { raisedBedId: deletedBedId, positionIndex: 0 },
        ])
        .returning({
            id: raisedBedFields.id,
            positionIndex: raisedBedFields.positionIndex,
        });
    assert.ok(field);

    assert.deepEqual(
        await getOwnedGardenOperationTargets({ accountId, gardenId }),
        {
            id: gardenId,
            raisedBeds: [
                {
                    id: bedId,
                    name: 'Sjetva',
                    status: 'active',
                    blockId,
                    fields: [field],
                },
            ],
        },
    );
    assert.equal(
        await getOwnedGardenOperationTargets({
            accountId: otherAccountId,
            gardenId,
        }),
        undefined,
    );
    assert.deepEqual(
        await getOwnedGardenOperationTargets({
            accountId: otherAccountId,
            gardenId: otherGardenId,
        }),
        { id: otherGardenId, raisedBeds: [] },
    );

    await deleteGarden(gardenId);
    assert.equal(
        await getOwnedGardenOperationTargets({ accountId, gardenId }),
        undefined,
    );
});

test('getAccountGardens returns gardens for account', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const gardens = await getAccountGardens(accountId);
    assert.ok(Array.isArray(gardens));
    assert.ok(gardens.some((g) => g.id === gardenId));
});

test('getAccountGardensMetadata returns account gardens without raised beds', async () => {
    createTestDb();
    const accountId = await createAccount();
    const otherAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({
        name: 'Metadata Garden',
        accountId,
        farmId,
    });
    const deletedGardenId = await createTestGarden({
        name: 'Deleted Metadata Garden',
        accountId,
        farmId,
    });
    await createTestGarden({
        name: 'Later Metadata Garden',
        accountId,
        farmId,
    });
    await createTestGarden({ accountId: otherAccountId, farmId });
    await deleteGarden(deletedGardenId);

    const gardens = await getAccountGardensMetadata(accountId);
    const enrichedGardens = await getAccountGardens(accountId);
    const garden = gardens.find((g) => g.id === gardenId);

    assert.deepStrictEqual(
        gardens.map((g) => g.id),
        enrichedGardens.map((g) => g.id),
    );
    assert.ok(garden);
    assert.strictEqual(garden.name, 'Metadata Garden');
    assert.strictEqual(garden.accountId, accountId);
    assert.strictEqual(garden.isDeleted, false);
    assert.strictEqual(typeof garden.isSandbox, 'boolean');
    assert.strictEqual(typeof garden.isPublic, 'boolean');
    assert.strictEqual(typeof garden.backgroundPalette, 'string');
    assert.ok(garden.createdAt instanceof Date);
    assert.strictEqual(Object.hasOwn(garden, 'raisedBeds'), false);
    assert.strictEqual(
        gardens.some((g) => g.id === deletedGardenId),
        false,
    );
    assert.strictEqual(
        gardens.some((g) => g.accountId !== accountId),
        false,
    );
});

test('gardens are public by default and can be unlisted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const ownerId = await createTestUser({
        avatarUrl: 'https://cdn.example.com/avatar.webp',
        displayName: 'Vrtlarica Ana',
    });
    await storage().insert(accountUsers).values({
        accountId,
        userId: ownerId,
    });
    const farmId = await ensureFarmId();
    const publicGardenId = await createTestGarden({
        name: 'Public Garden',
        accountId,
        farmId,
    });
    const unlistedGardenId = await createTestGarden({
        name: 'Unlisted Garden',
        accountId,
        farmId,
    });

    const publicGarden = await getGarden(publicGardenId);
    assert.ok(publicGarden);
    assert.strictEqual(publicGarden.isPublic, true);

    await updateGarden({ id: unlistedGardenId, isPublic: false });

    const publicGardens = await getPublicGardens();
    assert.ok(publicGardens.some((garden) => garden.id === publicGardenId));
    assert.deepEqual(
        publicGardens.find((garden) => garden.id === publicGardenId)?.owner,
        {
            publicId: userIdToPublicId(ownerId),
            avatarUrl: 'https://cdn.example.com/avatar.webp',
            displayName: 'Vrtlarica Ana',
            achievementCount: 1,
        },
    );
    assert.ok(publicGardens.every((garden) => garden.id !== unlistedGardenId));
    assert.strictEqual(await getPublicGarden(unlistedGardenId), null);
    assert.strictEqual(
        (await getPublicGarden(publicGardenId))?.name,
        'Public Garden',
    );
});

test('public garden pages preserve full timestamp precision and ties when the anchor is unlisted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const createGarden = (name: string) =>
        createTestGarden({ name, accountId, farmId });
    const firstTie = await createGarden('First tie');
    const secondTie = await createGarden('Second tie');
    const newest = await createGarden('Newest');
    for (const { id, sortAt } of [
        { id: firstTie, sortAt: '2099-05-01T10:00:00.123456Z' },
        { id: secondTie, sortAt: '2099-05-01T10:00:00.123456Z' },
        { id: newest, sortAt: '2099-05-01T10:00:00.123457Z' },
    ]) {
        await storage()
            .update(gardens)
            .set({ updatedAt: sql`${sortAt}::timestamp` })
            .where(eq(gardens.id, id));
    }

    const firstPage = await getPublicGardensPage({ limit: 2 });
    assert.deepEqual(
        firstPage.items.map(({ id }) => id),
        [newest, firstTie],
    );
    assert.deepEqual(firstPage.nextCursor, {
        id: firstTie,
        sortAt: '2099-05-01T10:00:00.123456Z',
    });

    await updateGarden({ id: firstTie, isPublic: false });
    const nextPage = await getPublicGardensPage({
        cursor: firstPage.nextCursor,
        limit: 1,
    });
    assert.deepEqual(
        nextPage.items.map(({ id }) => id),
        [secondTie],
    );
});

test('public garden owners do not expose usernames as display names', async () => {
    createTestDb();
    const accountId = await createAccount();
    const ownerId = await createTestUser();
    await storage().insert(accountUsers).values({
        accountId,
        userId: ownerId,
    });
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });

    const garden = (await getPublicGardens()).find(
        (candidate) => candidate.id === gardenId,
    );

    assert.deepEqual(garden?.owner, {
        publicId: userIdToPublicId(ownerId),
        avatarUrl: null,
        displayName: 'Korisnik Gredica',
        achievementCount: 1,
    });
});

test('public gardens expose distinct account members in membership order', async () => {
    createTestDb();
    const accountId = await createAccount();
    const unrelatedAccountId = await createAccount();
    const firstUserId = await createTestUser({ displayName: '  Ana  ' });
    const secondUserId = await createTestUser({
        displayName: 'private@example.com',
    });
    const temporaryUserId = await createTestUser({ displayName: 'Guest' });
    const unrelatedUserId = await createTestUser({
        displayName: 'Other account',
    });
    await storage()
        .update(users)
        .set({ isTemporary: true })
        .where(eq(users.id, temporaryUserId));
    await storage()
        .insert(accountUsers)
        .values([
            {
                accountId,
                userId: firstUserId,
                createdAt: new Date('2026-01-01'),
            },
            {
                accountId,
                userId: secondUserId,
                createdAt: new Date('2026-01-02'),
            },
            {
                accountId,
                userId: firstUserId,
                createdAt: new Date('2026-01-03'),
            },
            { accountId, userId: temporaryUserId },
            { accountId: unrelatedAccountId, userId: unrelatedUserId },
        ]);
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const otherGardenId = await createTestGarden({
        accountId: unrelatedAccountId,
        farmId: await ensureFarmId(),
    });
    const gardens = await getPublicGardens();
    const listGarden = gardens.find((garden) => garden.id === gardenId);
    const detailGarden = await getPublicGarden(gardenId);
    const expectedMembers = [
        {
            publicId: userIdToPublicId(firstUserId),
            displayName: 'Ana',
            avatarUrl: null,
            achievementCount: 1,
        },
        {
            publicId: userIdToPublicId(secondUserId),
            displayName: 'Korisnik Gredica',
            avatarUrl: null,
            achievementCount: 1,
        },
    ];
    assert.deepEqual(listGarden?.members, expectedMembers);
    assert.deepEqual(detailGarden?.members, expectedMembers);
    assert.deepEqual(listGarden?.owner, expectedMembers[0]);
    assert.deepEqual(
        gardens
            .find((garden) => garden.id === otherGardenId)
            ?.members.map((member) => member.publicId),
        [userIdToPublicId(unrelatedUserId)],
    );

    await storage()
        .delete(accountUsers)
        .where(
            and(
                eq(accountUsers.accountId, accountId),
                eq(accountUsers.userId, secondUserId),
            ),
        );
    assert.deepEqual((await getPublicGarden(gardenId))?.members, [
        expectedMembers[0],
    ]);
    assert.deepEqual(
        (await getPublicGardens()).find((garden) => garden.id === gardenId)
            ?.members,
        [expectedMembers[0]],
    );
    await updateGarden({ id: gardenId, isPublic: false });
    assert.equal(await getPublicGarden(gardenId), null);
    assert.equal(
        (await getPublicGardens()).some((garden) => garden.id === gardenId),
        false,
    );
});

test('public gardens without registered members return an empty member list', async () => {
    createTestDb();
    const accountId = await createAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const garden = (await getPublicGardens()).find(
        (candidate) => candidate.id === gardenId,
    );
    assert.deepEqual(garden?.members, []);
    assert.equal(garden?.owner, null);
    assert.deepEqual((await getPublicGarden(gardenId))?.members, []);
});

test('sitemap sources count visible blocks but time-stamp their removal', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, isPublic: true });

    await createTestBlock(gardenId, 'Block_Grass');
    const removedBlockId = await createTestBlock(gardenId, 'Raised_Bed');

    // The sources are Redis-cached, so this reads what the database holds now
    // rather than whatever a previous call left in the cache.
    const sitemapSource = async () => {
        await bustGrediceCached(grediceCacheKeys.publicGardenSitemapSources);
        return (await getPublicGardenSitemapSources()).find(
            (garden) => garden.id === gardenId,
        );
    };

    const before = await sitemapSource();
    assert.strictEqual(before?.blockCount, 2);
    assert.strictEqual(before?.distinctBlockNameCount, 2);

    await deleteGardenBlock(gardenId, removedBlockId);

    const [removedBlock] = await storage()
        .select({ updatedAt: gardenBlocks.updatedAt })
        .from(gardenBlocks)
        .where(eq(gardenBlocks.id, removedBlockId));

    const after = await sitemapSource();
    assert.strictEqual(after?.blockCount, 1);
    assert.strictEqual(after?.distinctBlockNameCount, 1);

    // Removing a block changes the public page, so `lastmod` follows the
    // removal instead of falling back to a surviving block's timestamp.
    assert.deepEqual(after?.updatedAt, removedBlock?.updatedAt);
    assert.ok(before && after.updatedAt >= before.updatedAt);
});

test('sitemap timestamps follow a raised bed removal', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, isPublic: true });

    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    const sitemapSource = async () => {
        await bustGrediceCached(grediceCacheKeys.publicGardenSitemapSources);
        return (await getPublicGardenSitemapSources()).find(
            (garden) => garden.id === gardenId,
        );
    };

    const before = await sitemapSource();
    assert.ok(before);

    // Soft-deleting a raised bed writes only `raised_beds`: neither the bed's
    // block nor its plantings are touched, so that table is the only record of
    // a change the public page renders.
    await deleteRaisedBed(raisedBedId);

    const [removedRaisedBed] = await storage()
        .select({ updatedAt: raisedBedsTable.updatedAt })
        .from(raisedBedsTable)
        .where(eq(raisedBedsTable.id, raisedBedId));

    const after = await sitemapSource();
    assert.deepEqual(after?.updatedAt, removedRaisedBed?.updatedAt);
    assert.ok(after && after.updatedAt >= before.updatedAt);
});

test('garden previews replace atomically and reject older captures', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, isPublic: true });

    const firstRequestedAt = new Date('2026-07-11T10:00:00.000Z');
    const first = await replaceGardenPreview({
        gardenId,
        captureRequestId: randomUUID(),
        imageUrl: 'https://example.test/first.webp',
        pathname: `garden-previews/${gardenId.toString()}/first.webp`,
        contentType: 'image/webp',
        byteSize: 100,
        width: 1200,
        height: 630,
        sourceRevision: 'a'.repeat(64),
        rendererVersion: 'garden-preview-v1',
        captureRequestedAt: firstRequestedAt,
        capturedAt: firstRequestedAt,
    });
    assert.equal(first.status, 'accepted');
    assert.equal(
        (await getGarden(gardenId))?.previewImage?.sourceRevision,
        'a'.repeat(64),
    );
    assert.equal(
        (await getPublicGarden(gardenId))?.previewImage?.url,
        first.preview.imageUrl,
    );
    assert.equal(
        (await getPublicGardens()).find((garden) => garden.id === gardenId)
            ?.previewImage?.url,
        first.preview.imageUrl,
    );

    const night = await replaceGardenPreview({
        gardenId,
        phase: 'night',
        captureRequestId: randomUUID(),
        imageUrl: 'https://example.test/night.webp',
        pathname: `garden-previews/${gardenId.toString()}/night.webp`,
        contentType: 'image/webp',
        byteSize: 100,
        width: 1200,
        height: 630,
        sourceRevision: 'a'.repeat(64),
        rendererVersion: 'garden-preview-v1',
        captureRequestedAt: firstRequestedAt,
        capturedAt: firstRequestedAt,
    });
    assert.equal(night.status, 'accepted');
    assert.equal(
        (await getPublicGarden(gardenId))?.previewImages.night?.url,
        night.preview.imageUrl,
    );
    assert.equal(
        (await getPublicGarden(gardenId))?.previewImage?.url,
        first.preview.imageUrl,
    );

    const older = await replaceGardenPreview({
        gardenId,
        captureRequestId: randomUUID(),
        imageUrl: 'https://example.test/older.webp',
        pathname: `garden-previews/${gardenId.toString()}/older.webp`,
        contentType: 'image/webp',
        byteSize: 101,
        width: 1200,
        height: 630,
        sourceRevision: 'b'.repeat(64),
        rendererVersion: 'garden-preview-v1',
        captureRequestedAt: new Date('2026-07-11T09:59:59.000Z'),
        capturedAt: new Date('2026-07-11T10:00:01.000Z'),
    });
    assert.equal(older.status, 'rejected');
    assert.equal(
        (await getGardenPreview(gardenId))?.imageUrl,
        first.preview.imageUrl,
    );

    const removed = await removeGardenPreview(gardenId);
    assert.equal(removed?.imageUrl, first.preview.imageUrl);
    assert.equal(await getGardenPreview(gardenId), null);
    assert.equal(await getGardenPreview(gardenId, 'night'), null);
});

test('garden preview persistence rejects private gardens', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, isPublic: false });
    const capturedAt = new Date();

    const result = await replaceGardenPreview({
        gardenId,
        captureRequestId: randomUUID(),
        imageUrl: 'https://example.test/private.webp',
        pathname: `garden-previews/${gardenId.toString()}/private.webp`,
        contentType: 'image/webp',
        byteSize: 100,
        width: 1200,
        height: 630,
        sourceRevision: 'd'.repeat(64),
        rendererVersion: 'garden-preview-v1',
        captureRequestedAt: capturedAt,
        capturedAt,
    });

    assert.equal(result.status, 'rejected');
    if (result.status === 'rejected') {
        assert.equal(result.reason, 'garden_unavailable');
    }
});

test('garden likes are limited to visible gardens owned by other accounts', async () => {
    createTestDb();
    const ownerAccountId = await createAccount();
    const otherAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const userId = await createTestUser();
    const otherUserId = await createTestUser();
    const publicGardenId = await createTestGarden({
        name: 'Liked Garden',
        accountId: ownerAccountId,
        farmId,
    });
    const privateGardenId = await createTestGarden({
        name: 'Private Garden',
        accountId: ownerAccountId,
        farmId,
    });
    await updateGarden({ id: privateGardenId, isPublic: false });

    await assert.rejects(
        () =>
            setGardenLike({
                accountIds: [ownerAccountId],
                gardenId: publicGardenId,
                liked: true,
                userId,
            }),
        CannotLikeOwnGardenError,
    );
    await assert.rejects(
        () =>
            setGardenLike({
                accountIds: [otherAccountId],
                gardenId: privateGardenId,
                liked: true,
                userId,
            }),
        PublicGardenLikeTargetNotFoundError,
    );

    assert.deepStrictEqual(
        await setGardenLike({
            accountIds: [otherAccountId],
            gardenId: publicGardenId,
            liked: true,
            userId,
        }),
        {
            liked: true,
            likeCount: 1,
        },
    );
    assert.deepStrictEqual(
        await setGardenLike({
            accountIds: [otherAccountId],
            gardenId: publicGardenId,
            liked: true,
            userId,
        }),
        {
            liked: true,
            likeCount: 1,
        },
    );
    assert.deepStrictEqual(
        await setGardenLike({
            accountIds: [otherAccountId],
            gardenId: publicGardenId,
            liked: true,
            userId: otherUserId,
        }),
        {
            liked: true,
            likeCount: 2,
        },
    );

    const likeCounts = await getGardenLikeCounts([publicGardenId]);
    assert.strictEqual(likeCounts.get(publicGardenId), 2);
    assert.deepStrictEqual(
        (await listUserGardenLikes({ userId })).map((like) => like.gardenId),
        [publicGardenId],
    );
    assert.deepStrictEqual(
        Array.from(await getUserLikedGardenIds({ userId })),
        [publicGardenId],
    );
    assert.deepStrictEqual(
        await setGardenLike({
            accountIds: [otherAccountId],
            gardenId: publicGardenId,
            liked: false,
            userId,
        }),
        {
            liked: false,
            likeCount: 1,
        },
    );
});

test('countRaisedBedsByAccount counts active raised beds for account quota', async () => {
    createTestDb();
    const accountId = await createAccount();
    const otherAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const otherGardenId = await createTestGarden({
        accountId: otherAccountId,
        farmId,
    });
    const firstBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const secondBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const otherBlockId = await createTestBlock(otherGardenId, 'Raised_Bed');
    const firstRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        firstBlockId,
    );
    await createTestRaisedBed(gardenId, accountId, secondBlockId);
    const otherRaisedBedId = await createTestRaisedBed(
        otherGardenId,
        otherAccountId,
        otherBlockId,
    );

    await updateRaisedBed({ id: firstRaisedBedId, status: 'active' });
    await updateRaisedBed({ id: otherRaisedBedId, status: 'active' });

    assert.strictEqual(
        await countRaisedBedsByAccount(accountId, { status: 'active' }),
        1,
    );
    assert.strictEqual(await countRaisedBedsByAccount(accountId), 2);
});

test('accountHasActiveRaisedBed returns true for an active raised bed in an account garden', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await updateRaisedBed({ id: raisedBedId, status: 'active' });

    assert.strictEqual(await accountHasActiveRaisedBed(accountId), true);
});

test('accountHasActiveRaisedBed returns false when account beds are not active', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    await createTestRaisedBed(gardenId, accountId, blockId);

    assert.strictEqual(await accountHasActiveRaisedBed(accountId), false);
});

test('accountHasActiveRaisedBed returns false when the account has no gardens', async () => {
    createTestDb();
    const accountId = await createAccount();

    assert.strictEqual(await accountHasActiveRaisedBed(accountId), false);
});

test('accountHasActiveRaisedBed ignores active beds in soft-deleted gardens', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await updateRaisedBed({ id: raisedBedId, status: 'active' });
    await deleteGarden(gardenId);

    assert.strictEqual(await accountHasActiveRaisedBed(accountId), false);
});

test('countActiveRaisedBedsForGarden counts only active beds in the requested garden', async () => {
    createTestDb();
    const accountId = await createAccount();
    const otherAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const otherGardenId = await createTestGarden({
        accountId: otherAccountId,
        farmId,
    });
    const activeBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const inactiveBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const otherBlockId = await createTestBlock(otherGardenId, 'Raised_Bed');
    const activeRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        activeBlockId,
    );
    await createTestRaisedBed(gardenId, accountId, inactiveBlockId);
    const otherRaisedBedId = await createTestRaisedBed(
        otherGardenId,
        otherAccountId,
        otherBlockId,
    );

    await updateRaisedBed({ id: activeRaisedBedId, status: 'active' });
    await updateRaisedBed({ id: otherRaisedBedId, status: 'active' });

    assert.strictEqual(await countActiveRaisedBedsForGarden(gardenId), 1);
});

test('deleteGardenIfNoActiveRaisedBeds blocks gardens with active raised beds', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await updateRaisedBed({ id: raisedBedId, status: 'active' });

    assert.deepStrictEqual(await deleteGardenIfNoActiveRaisedBeds(gardenId), {
        activeRaisedBedCount: 1,
        deleted: false,
    });
    assert.ok(await getGarden(gardenId));
});

test('deleteGardenIfNoActiveRaisedBeds deletes gardens with only inactive or abandoned beds', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const newBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const abandonedBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    await createTestRaisedBed(gardenId, accountId, newBlockId);
    const abandonedRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        abandonedBlockId,
    );

    await updateRaisedBed({ id: abandonedRaisedBedId, status: 'abandoned' });

    assert.deepStrictEqual(await deleteGardenIfNoActiveRaisedBeds(gardenId), {
        activeRaisedBedCount: 0,
        deleted: true,
    });
    assert.strictEqual(await getGarden(gardenId), null);
});

test('accountHasActiveRaisedBed uses the garden owner instead of the raised-bed account', async () => {
    createTestDb();
    const gardenOwnerAccountId = await createAccount();
    const raisedBedAccountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({
        accountId: gardenOwnerAccountId,
        farmId,
    });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(
        gardenId,
        raisedBedAccountId,
        blockId,
    );

    await updateRaisedBed({ id: raisedBedId, status: 'active' });

    assert.strictEqual(
        await accountHasActiveRaisedBed(gardenOwnerAccountId),
        true,
    );
    assert.strictEqual(
        await accountHasActiveRaisedBed(raisedBedAccountId),
        false,
    );
});

test('getGarden returns correct garden', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(garden.id, gardenId);
});

test('updateGarden updates garden name', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, name: 'Updated Garden' });
    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(garden?.name, 'Updated Garden');
});

test('updateGarden updates garden background palette', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await updateGarden({ id: gardenId, backgroundPalette: 'purple' });
    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(garden.backgroundPalette, 'purple');
});

test('deleteGarden marks garden as deleted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await deleteGarden(gardenId);
    const garden = await getGarden(gardenId);
    assert.strictEqual(garden, null);
});

test('createGardenBlock persists and emits the appearance variant', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'Rabbit', 1);
    const blocks = await getGardenBlocks(gardenId);
    assert.strictEqual(
        blocks.find((block) => block.id === blockId)?.variant,
        1,
    );

    const placementEvents = await getEvents(
        knownEventTypes.gardens.blockPlace,
        [gardenId.toString()],
    );
    assert.equal(placementEvents.at(-1)?.version, 2);
    assert.deepStrictEqual(placementEvents.at(-1)?.data, {
        id: blockId,
        name: 'Rabbit',
        variant: 1,
    });
});

test('createGardenBlock persists the Horse variant and records it in the placement event', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });

    const blockId = await createGardenBlock(gardenId, 'Horse', 5);
    const block = await getGardenBlock(gardenId, blockId);
    const placementEvents = await getAllEvents(
        knownEventTypes.gardens.blockPlace,
        [gardenId.toString()],
    );
    const placementEvent = placementEvents.find(
        (event) => event.data?.id === blockId,
    );

    assert.equal(block?.variant, 5);
    assert.equal(placementEvent?.version, 2);
    assert.deepEqual(placementEvent?.data, {
        id: blockId,
        name: 'Horse',
        variant: 5,
    });
});

test('createGardenBlock persists the placement-selected Cow coat in storage and events', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });

    const blockId = await createGardenBlock(gardenId, 'Cow', 1);
    const block = await getGardenBlock(gardenId, blockId);
    const placementEvents = await getAllEvents(
        knownEventTypes.gardens.blockPlace,
        [gardenId.toString()],
    );
    const placementEvent = placementEvents.find(
        (event) => event.data?.id === blockId,
    );

    assert.equal(block?.variant, 1);
    assert.equal(placementEvent?.version, 2);
    assert.deepEqual(placementEvent?.data, {
        id: blockId,
        name: 'Cow',
        variant: 1,
    });
});

test('getGardenBlock returns correct block', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'BlockA');
    const block = await getGardenBlock(gardenId, blockId);
    assert.ok(block);
    assert.strictEqual(block.id, blockId);
});

test('updateGardenBlock updates block', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'WoodenSign');
    const updated = await updateGardenBlock(gardenId, {
        id: blockId,
        message: 'MOJ VRT',
        rotation: 1,
    });
    const block = await getGardenBlock(gardenId, blockId);
    assert.strictEqual(updated, true);
    assert.ok(block);
    assert.strictEqual(block?.message, 'MOJ VRT');
    assert.strictEqual(block?.rotation, 1);
});

test('updateGardenBlock only updates a block in the selected garden', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const otherGardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'WoodenSign');

    const updated = await updateGardenBlock(otherGardenId, {
        id: blockId,
        message: 'KRIVI VRT',
    });

    assert.strictEqual(updated, false);
    const block = await getGardenBlock(gardenId, blockId);
    assert.ok(block);
    assert.strictEqual(block.message, null);
});

test('updateGardenBlock does not restore or modify a deleted block', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'WoodenSign');
    await deleteGardenBlock(gardenId, blockId);

    const updated = await updateGardenBlock(gardenId, {
        id: blockId,
        message: 'NE SMIJE',
    });

    assert.strictEqual(updated, false);
    assert.strictEqual(await getGardenBlock(gardenId, blockId), null);
});

test('deleteGardenBlock marks block as deleted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createGardenBlock(gardenId, 'BlockA');
    await deleteGardenBlock(gardenId, blockId);
    const block = await getGardenBlock(gardenId, blockId);
    assert.strictEqual(block, null);
});

test('getGardenStacks returns stacks for garden', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 0, y: 0 });
    const stacks = await getGardenStacks(gardenId);
    assert.ok(Array.isArray(stacks));
    assert.ok(stacks.length > 0);
});

test('getGardenStack returns correct stack', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 1, y: 2 });
    const stack = await getGardenStack(gardenId, { x: 1, y: 2 });
    assert.ok(stack);
    assert.strictEqual(stack.positionX, 1);
    assert.strictEqual(stack.positionY, 2);
});

test('createGardenStack returns false if stack exists', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 0, y: 0 });
    const result = await createGardenStack(gardenId, { x: 0, y: 0 });
    assert.strictEqual(result, false);
});

test('createGardenStack reuses a soft-deleted stack at the same position', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });

    await createGardenStack(gardenId, { x: 7, y: 7 });
    await updateGardenStack(gardenId, {
        x: 7,
        y: 7,
        blocks: ['block-a', 'block-b'],
    });
    await deleteGardenStack(gardenId, { x: 7, y: 7 });

    const result = await createGardenStack(gardenId, { x: 7, y: 7 });
    assert.strictEqual(result, true);

    const stack = await getGardenStack(gardenId, { x: 7, y: 7 });
    assert.ok(stack);
    assert.deepStrictEqual(stack.blocks, []);

    // Only one row should exist at (7, 7) — the reused one — instead of
    // accumulating a fresh insert alongside the soft-deleted original.
    const db = createTestDb();
    const allStacksAtPosition = await db
        .select()
        .from(gardenStacks)
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, 7),
                eq(gardenStacks.positionY, 7),
            ),
        );
    assert.strictEqual(allStacksAtPosition.length, 1);
    assert.strictEqual(allStacksAtPosition[0].isDeleted, false);
});

test('updateGardenStack updates stack blocks', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 2, y: 3 });
    await updateGardenStack(gardenId, {
        x: 2,
        y: 3,
        blocks: ['block1', 'block2'],
    });
    const stack = await getGardenStack(gardenId, { x: 2, y: 3 });
    assert.ok(stack);
    assert.deepStrictEqual(stack?.blocks, ['block1', 'block2']);
});

test('updateGardenStack throws if stack does not exist', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await assert.rejects(
        () => updateGardenStack(gardenId, { x: 99, y: 99, blocks: [] }),
        /Stack not found/,
    );
});

test('deleteGardenStack marks stack as deleted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 5, y: 5 });
    await deleteGardenStack(gardenId, { x: 5, y: 5 });
    const stack = await getGardenStack(gardenId, { x: 5, y: 5 });
    assert.strictEqual(stack, null);
});

test('getGarden excludes deleted stacks', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    await createGardenStack(gardenId, { x: 1, y: 1 });
    await createGardenStack(gardenId, { x: 2, y: 2 });
    await deleteGardenStack(gardenId, { x: 1, y: 1 });

    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(garden.stacks.length, 1);
    assert.strictEqual(garden.stacks[0].positionX, 2);
    assert.strictEqual(garden.stacks[0].positionY, 2);
});

// Edge cases

test('getGarden returns null for non-existent garden', async () => {
    createTestDb();
    const garden = await getGarden(99999);
    assert.strictEqual(garden, null);
});

test('getGardenBlock returns null for non-existent block', async () => {
    createTestDb();
    const block = await getGardenBlock(1, 'nonexistent');
    assert.strictEqual(block, null);
});

test('getGardenStack returns null for non-existent stack', async () => {
    createTestDb();
    const stack = await getGardenStack(1, { x: 42, y: 42 });
    assert.strictEqual(stack, null);
});

test('createDefaultGardenForAccount creates garden with default layout', async () => {
    createTestDb();
    const accountId = await createAccount();
    await ensureFarmId();

    const gardenId = await createDefaultGardenForAccount({
        accountId,
        name: 'Test Default Garden',
    });

    // Verify garden was created
    const garden = await getGarden(gardenId);
    assert.ok(garden, 'Garden should be created');
    assert.strictEqual(garden?.name, 'Test Default Garden');
    assert.strictEqual(garden?.accountId, accountId);

    // Verify stacks were created (4x3 grid: x=-1..2, y=-1..1)
    const stacks = await getGardenStacks(gardenId);
    assert.strictEqual(stacks.length, 12, 'Should have 12 stacks (4x3 grid)');

    // Verify blocks were created
    const blocks = await getGardenBlocks(gardenId);
    assert.ok(
        blocks.length > 0,
        `Should have blocks created (found ${blocks.length})`,
    );

    const grassBlocks = blocks.filter((b) => b.name === 'Block_Grass');
    const raisedBedBlocks = blocks.filter((b) => b.name === 'Raised_Bed');

    // 12 grass blocks + one spanning raised bed = 13 total blocks
    assert.strictEqual(grassBlocks.length, 12, 'Should have 12 grass blocks');
    assert.strictEqual(
        raisedBedBlocks.length,
        1,
        'Should have one raised bed block',
    );
    assert.strictEqual(
        raisedBedBlocks[0]?.rotation,
        1,
        'Raised bed should span the adjacent stack',
    );

    // Verify one raised-bed record is linked to the spanning block at (0,0)
    const raisedBeds = await getRaisedBeds(gardenId);
    assert.strictEqual(raisedBeds.length, 1, 'Should have one raised bed');
    assert.strictEqual(raisedBeds[0]?.blockId, raisedBedBlocks[0]?.id);

    // Verify specific stacks have correct blocks
    const stack00 = await getGardenStack(gardenId, { x: 0, y: 0 });
    const stack10 = await getGardenStack(gardenId, { x: 1, y: 0 });
    assert.ok(stack00, 'Stack at (0,0) should exist');
    assert.ok(stack10, 'Stack at (1,0) should exist');
    assert.strictEqual(
        stack00?.blocks.length,
        2,
        'Stack (0,0) should have 2 blocks (grass + raised bed)',
    );
    assert.strictEqual(
        stack10?.blocks.length,
        1,
        'Stack (1,0) should store only its grass block',
    );
});

test('raised-bed reads include latest images from the last photography operation', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    const olderPhotoOperationId = await createOperation({
        accountId,
        entityId: RAISED_BED_PHOTO_OPERATION_ID,
        entityTypeName: 'operation',
        gardenId,
        raisedBedId,
    });
    const nonPhotoOperationId = await createOperation({
        accountId,
        entityId: 1,
        entityTypeName: 'operation',
        gardenId,
        raisedBedId,
    });
    const newerPhotoOperationId = await createOperation({
        accountId,
        entityId: RAISED_BED_PHOTO_OPERATION_ID,
        entityTypeName: 'operation',
        gardenId,
        raisedBedId,
    });
    const replannedPhotoOperationId = await createOperation({
        accountId,
        entityId: RAISED_BED_PHOTO_OPERATION_ID,
        entityTypeName: 'operation',
        gardenId,
        raisedBedId,
    });

    await createEvent({
        ...knownEvents.operations.completedV1(
            olderPhotoOperationId.toString(),
            {
                completedBy: 'test-user',
                images: ['https://cdn.gredice.com/older-photo.jpg'],
            },
        ),
        createdAt: new Date('2026-06-01T08:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.operations.completedV1(nonPhotoOperationId.toString(), {
            completedBy: 'test-user',
            images: ['https://cdn.gredice.com/non-photo.jpg'],
        }),
        createdAt: new Date('2026-06-02T08:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.operations.completedV1(
            newerPhotoOperationId.toString(),
            {
                completedBy: 'test-user',
                images: [
                    'https://cdn.gredice.com/latest-photo-1.jpg',
                    'https://cdn.gredice.com/latest-photo-2.jpg',
                ],
            },
        ),
        createdAt: new Date('2026-06-03T08:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.operations.completedV1(
            replannedPhotoOperationId.toString(),
            {
                completedBy: 'test-user',
                images: ['https://cdn.gredice.com/replanned-photo.jpg'],
            },
        ),
        createdAt: new Date('2026-06-04T08:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.operations.scheduledV1(
            replannedPhotoOperationId.toString(),
            {
                scheduledDate: '2026-06-06T08:00:00.000Z',
            },
        ),
        createdAt: new Date('2026-06-05T08:00:00.000Z'),
    });

    const [gardenRaisedBed] = await getRaisedBeds(gardenId);
    assert.strictEqual(
        gardenRaisedBed?.latestPhotoOperation?.id,
        newerPhotoOperationId,
    );
    assert.deepStrictEqual(gardenRaisedBed?.latestPhotoOperation?.imageUrls, [
        'https://cdn.gredice.com/latest-photo-1.jpg',
        'https://cdn.gredice.com/latest-photo-2.jpg',
    ]);

    const listedRaisedBed = (await getAllRaisedBedsFiltered()).find(
        (bed) => bed.id === raisedBedId,
    );
    assert.strictEqual(
        listedRaisedBed?.latestPhotoOperation?.id,
        newerPhotoOperationId,
    );
    assert.notStrictEqual(
        listedRaisedBed?.latestPhotoOperation?.id,
        nonPhotoOperationId,
    );
    assert.notStrictEqual(
        listedRaisedBed?.latestPhotoOperation?.id,
        replannedPhotoOperationId,
    );
});

test('getRaisedBedFieldsWithEventsForBeds matches single-bed projections', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const firstBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const secondBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const firstRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        firstBlockId,
    );
    const secondRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        secondBlockId,
    );

    await upsertRaisedBedField({
        raisedBedId: firstRaisedBedId,
        positionIndex: 0,
    });
    await upsertRaisedBedField({
        raisedBedId: secondRaisedBedId,
        positionIndex: 1,
    });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${firstRaisedBedId.toString()}|0`,
            {
                plantSortId: '101',
                scheduledDate: new Date(
                    '2026-04-01T00:00:00.000Z',
                ).toISOString(),
                sowingLocation: 'greenhouse',
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${secondRaisedBedId.toString()}|1`,
            {
                plantSortId: '202',
                scheduledDate: new Date(
                    '2026-04-02T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );

    const bulkFields = await getRaisedBedFieldsWithEventsForBeds([
        firstRaisedBedId,
        secondRaisedBedId,
    ]);

    assert.deepStrictEqual(
        bulkFields.get(firstRaisedBedId) ?? [],
        await getRaisedBedFieldsWithEvents(firstRaisedBedId),
    );
    assert.deepStrictEqual(
        bulkFields.get(secondRaisedBedId) ?? [],
        await getRaisedBedFieldsWithEvents(secondRaisedBedId),
    );
});

test('getRaisedBedMetadataByIds returns lightweight raised-bed metadata', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const firstBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const secondBlockId = await createTestBlock(gardenId, 'Raised_Bed');
    const firstRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        firstBlockId,
    );
    const secondRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        secondBlockId,
    );

    await updateRaisedBed({
        id: firstRaisedBedId,
        name: 'Test Raised Bed',
        physicalId: 'G-001',
    });

    const metadata = await getRaisedBedMetadataByIds([
        secondRaisedBedId,
        firstRaisedBedId,
        firstRaisedBedId,
        99999,
    ]);

    assert.deepStrictEqual(
        metadata.map((raisedBed) => raisedBed.id),
        [firstRaisedBedId, secondRaisedBedId],
    );
    assert.deepStrictEqual(metadata[0], {
        id: firstRaisedBedId,
        name: 'Test Raised Bed',
        physicalId: 'G-001',
    });
    assert.strictEqual(metadata[1].id, secondRaisedBedId);
    assert.strictEqual(typeof metadata[1].name, 'string');
    assert.ok(metadata[1].name.length > 0);
    assert.strictEqual(metadata[1].physicalId, null);
    assert.ok(!('fields' in metadata[0]));
});

test('createDefaultGardenForAccount uses default name when not provided', async () => {
    createTestDb();
    const accountId = await createAccount();
    await ensureFarmId();

    const gardenId = await createDefaultGardenForAccount({ accountId });

    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(
        garden?.name,
        'Moj vrt',
        'Should use default name "Moj vrt"',
    );
});

test('createDefaultGardenForAccount trims whitespace from name', async () => {
    createTestDb();
    const accountId = await createAccount();
    await ensureFarmId();

    const gardenId = await createDefaultGardenForAccount({
        accountId,
        name: '  My Garden  ',
    });

    const garden = await getGarden(gardenId);
    assert.ok(garden);
    assert.strictEqual(
        garden?.name,
        'My Garden',
        'Should trim whitespace from name',
    );
});
