import assert from 'node:assert/strict';
import test from 'node:test';
import {
    AccountDeletionInProgressError,
    AdventCampaignInventoryUnavailableError,
    type AdventCampaignReward,
    createAccount,
    createEvent,
    entities,
    getAdventCalendarOpenEvents,
    getAdventCampaignReceipts,
    getInventory,
    getSunflowers,
    knownEvents,
    markAccountDeletionStarted,
    openAdventCampaignDay,
    withAccountDeletionFenceTransaction,
} from '@gredice/storage';
import { createTestDb } from './testDb';

const campaignId = 'calendar-2026';
const openTime = new Date('2026-12-01T10:00:00Z');
const clock = () => openTime;
const sunflowerReward = {
    kind: 'sunflowers',
    amount: 5,
} satisfies AdventCampaignReward;

async function createInventoryReward(state: 'published' | 'draft') {
    const [entity] = await createTestDb()
        .insert(entities)
        .values({ entityTypeName: 'block', state })
        .returning({ id: entities.id });
    assert.ok(entity);
    return {
        kind: 'inventory',
        entityTypeName: 'block',
        entityId: String(entity.id),
        amount: 2,
        title: 'Lampion',
    } satisfies AdventCampaignReward;
}

test('grants to wallet and account inventory once, returning the same receipt to concurrent callers', async () => {
    createTestDb();
    const accountId = await createAccount();
    const initialSunflowers = await getSunflowers(accountId);
    const inventoryReward = await createInventoryReward('published');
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
    assert.deepEqual(replay, { receipt, replayed: true });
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

test('rolls back earlier grants if a later inventory reward is unpublished', async () => {
    createTestDb();
    const accountId = await createAccount();
    const initialSunflowers = await getSunflowers(accountId);
    const inventoryReward = await createInventoryReward('draft');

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
