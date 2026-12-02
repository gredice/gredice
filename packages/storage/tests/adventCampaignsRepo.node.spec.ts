import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
    AccountDeletionInProgressError,
    AdventCampaignInventoryUnavailableError,
    type AdventCampaignReward,
    addGardenBoxInventoryItem,
    addInventoryItem,
    createAccount,
    createEvent,
    createGardenBlock,
    createGardenStack,
    entities,
    entityTypes,
    getAdventCalendarOpenEvents,
    getAdventCampaignProgress,
    getAdventCampaignReceipts,
    getAllEvents,
    getInventory,
    getSunflowers,
    knownEvents,
    knownEventTypes,
    markAccountDeletionStarted,
    openAdventCampaignDay,
    updateGardenStack,
    withAccountDeletionFenceTransaction,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestGarden, ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

const campaignId = 'calendar-2026';
const openTime = new Date('2026-12-01T10:00:00Z');
const clock = () => openTime;
const sunflowerReward = {
    kind: 'sunflowers',
    amount: 5,
} satisfies AdventCampaignReward;

async function createInventoryReward(
    context: TestContext,
    state: 'published' | 'draft',
) {
    const db = createTestDb();
    const existing = await db.query.entityTypes.findFirst({
        where: eq(entityTypes.name, 'block'),
    });
    const seeded = existing
        ? undefined
        : (
              await db
                  .insert(entityTypes)
                  .values({ name: 'block', label: 'Block' })
                  .returning({ id: entityTypes.id })
          )[0];
    const [entity] = await db
        .insert(entities)
        .values({ entityTypeName: 'block', state })
        .returning({ id: entities.id });
    assert.ok(entity);
    context.after(async () => {
        await db.delete(entities).where(eq(entities.id, entity.id));
        if (seeded)
            await db.delete(entityTypes).where(eq(entityTypes.id, seeded.id));
    });
    return {
        kind: 'inventory',
        entityTypeName: 'block',
        entityId: String(entity.id),
        amount: 2,
        title: 'Lampion',
    } satisfies AdventCampaignReward;
}

test('grants to wallet and account inventory once, returning the same receipt to concurrent callers', async (context) => {
    createTestDb();
    const accountId = await createAccount();
    const initialSunflowers = await getSunflowers(accountId);
    const inventoryReward = await createInventoryReward(context, 'published');
    const rewards = [sunflowerReward, inventoryReward];
    let rewardSelections = 0;
    const open = () =>
        openAdventCampaignDay({
            accountId,
            campaignId,
            day: 1,
            clock,
            resolveRewards: ({ openedDays }) => {
                assert.deepEqual(openedDays, []);
                rewardSelections += 1;
                return rewards;
            },
        });

    const results = await Promise.all([open(), open(), open()]);
    const receipt = {
        campaignId,
        day: 1,
        openedAt: openTime.toISOString(),
        rewards,
    };
    assert.equal(rewardSelections, 1);
    assert.equal(results.filter((result) => !result.replayed).length, 1);
    assert.deepEqual(
        results.map((result) => result.receipt),
        [receipt, receipt, receipt],
    );
    assert.deepEqual(await getAdventCampaignReceipts(accountId, campaignId), [
        receipt,
    ]);
    assert.equal(
        await getSunflowers(accountId),
        initialSunflowers + sunflowerReward.amount,
    );
    assert.deepEqual(
        (await getInventory(accountId)).map(
            ({ entityTypeName, entityId, amount }) => ({
                entityTypeName,
                entityId,
                amount,
            }),
        ),
        [
            {
                entityTypeName: 'block',
                entityId: inventoryReward.entityId,
                amount: 2,
            },
        ],
    );

    const replay = await openAdventCampaignDay({
        accountId,
        campaignId,
        day: 1,
        clock: () => new Date('2026-12-25T10:00:00Z'),
        resolveRewards: () =>
            assert.fail(
                'an existing receipt does not select or grant rewards again',
            ),
    });
    assert.deepEqual(replay, {
        receipt,
        replayed: true,
        openedDays: [1],
        physicalGiftEarned: false,
    });
});

test('Day 1 grants one tree to a new account and recognizes all three places an account can own it', async (context) => {
    createTestDb();
    const { entityId } = await createInventoryReward(context, 'published');
    const farmId = await ensureFarmId();

    for (const owned of ['missing', 'backpack', 'placed', 'garden-box']) {
        const accountId = await createAccount();
        const tree = { entityTypeName: 'block', entityId, amount: 1 };
        if (owned === 'backpack') await addInventoryItem(accountId, tree);
        if (owned === 'placed' || owned === 'garden-box') {
            const gardenId = await createTestGarden({ accountId, farmId });
            const blockId = await createGardenBlock(
                gardenId,
                owned === 'placed' ? 'PineAdvent' : 'GardenBox',
            );
            const position = { x: 4, y: 4 };
            await createGardenStack(gardenId, position);
            await updateGardenStack(gardenId, {
                ...position,
                blocks: [blockId],
            });
            if (owned === 'garden-box')
                await addGardenBoxInventoryItem(
                    accountId,
                    gardenId,
                    blockId,
                    tree,
                );
        }

        const open = (day: number) =>
            openAdventCampaignDay({
                accountId,
                campaignId,
                day,
                firstDayTreeEntityId: entityId,
                clock,
                resolveRewards: () => [sunflowerReward],
            });
        const [first, retry] = await Promise.all([open(1), open(1)]);
        assert.deepEqual(first.receipt, retry.receipt);
        assert.equal(Number(first.replayed) + Number(retry.replayed), 1);
        assert.deepEqual(
            first.receipt.rewards,
            owned === 'missing'
                ? [
                      sunflowerReward,
                      { ...tree, kind: 'inventory', title: 'Adventski bor' },
                  ]
                : [sunflowerReward],
        );
        assert.equal(
            (await getInventory(accountId)).find(
                (item) => item.entityId === entityId,
            )?.amount ?? 0,
            owned === 'missing' || owned === 'backpack' ? 1 : 0,
        );
        assert.deepEqual((await open(2)).receipt.rewards, [sunflowerReward]);
    }
});

test('reads attendance only for the current account and campaign, with legacy 2025 history intact', async () => {
    createTestDb();
    const accountId = await createAccount();
    const otherAccountId = await createAccount();
    const otherCampaignId = 'calendar-2027';
    await createEvent(
        knownEvents.occasions.adventCalendarOpenedV1(accountId, {
            year: 2025,
            day: 3,
            openedBy: 'legacy-user',
            awards: [],
        }),
    );

    for (const otherOpening of [
        { accountId, campaignId: otherCampaignId },
        { accountId: otherAccountId, campaignId },
    ]) {
        await openAdventCampaignDay({
            ...otherOpening,
            day: 2,
            clock,
            resolveRewards: () => [sunflowerReward],
        });
    }
    const first = await openAdventCampaignDay({
        accountId,
        campaignId,
        day: 1,
        clock,
        resolveRewards: ({ openedDays }) => {
            assert.deepEqual(openedDays, []);
            return [sunflowerReward];
        },
    });
    const second = await openAdventCampaignDay({
        accountId,
        campaignId,
        day: 2,
        clock,
        resolveRewards: ({ openedDays }) => {
            assert.deepEqual(openedDays, [1]);
            return [sunflowerReward];
        },
    });

    assert.deepEqual(await getAdventCampaignReceipts(accountId, campaignId), [
        first.receipt,
        second.receipt,
    ]);
    assert.deepEqual(
        await getAdventCampaignReceipts(accountId, 'calendar-2025'),
        [],
    );
    assert.deepEqual(
        (await getAdventCalendarOpenEvents(accountId, 2025)).map(
            (event) => event.data.day,
        ),
        [3],
    );
});

test('rolls back earlier grants if a later inventory reward is unpublished', async (context) => {
    createTestDb();
    const accountId = await createAccount();
    const initialSunflowers = await getSunflowers(accountId);
    const inventoryReward = await createInventoryReward(context, 'draft');

    await assert.rejects(
        openAdventCampaignDay({
            accountId,
            campaignId,
            day: 1,
            clock,
            resolveRewards: () => [sunflowerReward, inventoryReward],
        }),
        AdventCampaignInventoryUnavailableError,
    );

    assert.equal(await getSunflowers(accountId), initialSunflowers);
    assert.deepEqual(await getInventory(accountId), []);
    assert.deepEqual(
        await getAdventCampaignReceipts(accountId, campaignId),
        [],
    );

    const retry = await openAdventCampaignDay({
        accountId,
        campaignId,
        day: 1,
        clock,
        resolveRewards: () => [sunflowerReward],
    });
    assert.equal(retry.replayed, false);
    assert.equal(
        await getSunflowers(accountId),
        initialSunflowers + sunflowerReward.amount,
    );
});

test('twenty-four distinct days earn one physical gift, independently of the final random gift', async () => {
    createTestDb();
    const physicalCampaignId = 'calendar-2026-physical-test';
    const accountId = await createAccount();
    const partialAccountId = await createAccount();
    const initialSunflowers = await getSunflowers(accountId);
    const physicalGiftRequiredDays = { year: 2026, totalDays: 24 };
    let rewardSelections = 0;
    function open(day: number, owner = accountId) {
        return openAdventCampaignDay({
            accountId: owner,
            campaignId: physicalCampaignId,
            day,
            clock: () => new Date(Date.UTC(2026, 11, day === 23 ? 24 : day)),
            physicalGiftRequiredDays,
            resolveRewards: () => {
                rewardSelections += 1;
                return [sunflowerReward];
            },
        });
    }
    for (let day = 1; day <= 22; day++) {
        assert.equal((await open(day)).physicalGiftEarned, false);
    }
    assert.equal((await open(24)).physicalGiftEarned, false);
    const final = await Promise.all([open(23), open(23)]);
    assert.equal(rewardSelections, 24);
    assert.equal(final.filter((result) => !result.replayed).length, 1);
    assert.deepEqual(final[0].receipt, final[1].receipt);
    assert.ok(final.every((result) => result.physicalGiftEarned));
    assert.equal(final[0].receipt.rewards.length, 1);
    assert.equal(
        await getSunflowers(accountId),
        initialSunflowers + sunflowerReward.amount * 24,
    );

    const earned = await getAllEvents(
        knownEventTypes.occasions.adventCampaignPhysicalGiftEarned,
        [accountId, partialAccountId],
    );
    assert.equal(earned.length, 1);
    assert.equal(earned[0]?.aggregateId, accountId);
    assert.deepEqual(earned[0]?.data, {
        calendarId: physicalCampaignId,
        year: 2026,
    });
    const progress = await getAdventCampaignProgress(
        accountId,
        physicalCampaignId,
    );
    assert.equal(progress.receipts.length, 24);
    assert.equal(progress.physicalGiftEarned, true);
    assert.equal((await open(24, partialAccountId)).physicalGiftEarned, false);
    assert.equal(
        (await getAdventCampaignProgress(partialAccountId, physicalCampaignId))
            .physicalGiftEarned,
        false,
    );
});

test('reads the clock after obtaining the wallet and account locks', async () => {
    createTestDb();
    const accountId = await createAccount();
    const midnightInZagreb = new Date('2026-12-01T23:00:00Z');
    let now = new Date('2026-12-01T22:59:59Z');
    const holderStarted = Promise.withResolvers<void>();
    const releaseHolder = Promise.withResolvers<void>();
    const holder = withAccountDeletionFenceTransaction(accountId, () => {
        holderStarted.resolve();
        return releaseHolder.promise;
    });
    await holderStarted.promise;

    const pending = openAdventCampaignDay({
        accountId,
        campaignId,
        day: 1,
        clock: () => now,
        resolveRewards: ({ now }) => {
            assert.equal(now.getTime(), midnightInZagreb.getTime());
            throw new Error('Opening window closed');
        },
    });
    const rejected = assert.rejects(pending, /Opening window closed/);
    now = midnightInZagreb;
    releaseHolder.resolve();
    await Promise.all([holder, rejected]);
    assert.deepEqual(
        await getAdventCampaignReceipts(accountId, campaignId),
        [],
    );
});

test('honors the account deletion fence before reading eligibility or granting rewards', async () => {
    createTestDb();
    const accountId = await createAccount();
    await withAccountDeletionFenceTransaction(accountId, (tx) =>
        markAccountDeletionStarted(accountId, tx),
    );

    await assert.rejects(
        openAdventCampaignDay({
            accountId,
            campaignId,
            day: 1,
            clock,
            resolveRewards: () =>
                assert.fail('account deletion must fence grants'),
        }),
        AccountDeletionInProgressError,
    );
    assert.deepEqual(
        await getAdventCampaignReceipts(accountId, campaignId),
        [],
    );
});
