import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { isAdventGiftBoxEntityId } from '@gredice/js/adventGiftBoxes';
import { createOccasionsRoutes } from '../../app/api/_handlers/occasionsRoutes';
import { apiTestApp } from '../http/apiRouteTestUtils';
import sampleManifest from './advent2026.rewardSchedule.json';
import {
    ADVENT_2026_CALENDAR_ID,
    AdventDayUnavailableError,
    getAdventCampaignOverview,
    getAdventCampaignStatus,
    getAdventFinalRewardStatus,
    getEnabledAdventCampaign,
    parseAdventCampaignConfig,
    resolveAdventCampaignRewards,
} from './adventCampaign';

const accountId = randomUUID();
const campaignPath = `/advent/campaigns/${ADVENT_2026_CALENDAR_ID}`;
const firstMidnight = '2026-11-30T23:00:00.000Z';
const secondMidnight = '2026-12-01T23:00:00.000Z';
const thirdMidnight = '2026-12-02T23:00:00.000Z';
const lastMidnight = '2026-12-23T23:00:00.000Z';
const christmasMidnight = '2026-12-24T23:00:00.000Z';
const afterAdvent = '2026-12-25T23:00:00.000Z';
const allRewards = Array.from({ length: 24 }, () => [
    { kind: 'sunflowers', amount: 50 },
    { kind: 'sunflowers', amount: 55 },
]);
const validConfig = {
    rulesUrl: 'https://www.gredice.com/legalno/natjecaji/advent-2026',
    rewardsByDay: allRewards,
};
const configString = JSON.stringify(validConfig);
const campaign = parseAdventCampaignConfig(configString);
assert.ok(campaign);

test('activates only on an explicit true flag and two or more gift variants for every day', () => {
    assert.equal(
        getEnabledAdventCampaign({ GREDICE_ADVENT_2026_CONFIG: configString }),
        null,
    );
    assert.equal(
        getEnabledAdventCampaign({ GREDICE_ADVENT_2026_ENABLED: 'true' }),
        null,
    );
    assert.equal(
        getEnabledAdventCampaign({
            GREDICE_ADVENT_2026_ENABLED: '1',
            GREDICE_ADVENT_2026_CONFIG: configString,
        }),
        null,
    );
    assert.ok(
        getEnabledAdventCampaign({
            GREDICE_ADVENT_2026_ENABLED: 'true',
            GREDICE_ADVENT_2026_CONFIG: configString,
        }),
    );
    for (const invalid of [
        '{',
        JSON.stringify({
            ...validConfig,
            rulesUrl: 'https://example.com/legalno/natjecaji/advent-2026',
        }),
        JSON.stringify({
            ...validConfig,
            rulesUrl: 'https://www.gredice.com/legalno/natjecaji/advent-2025',
        }),
        JSON.stringify({ ...validConfig, rewardsByDay: allRewards.slice(1) }),
        JSON.stringify({
            ...validConfig,
            rewardsByDay: [[], ...allRewards.slice(1)],
        }),
        JSON.stringify({
            ...validConfig,
            rewardsByDay: [[allRewards[0][0]], ...allRewards.slice(1)],
        }),
        JSON.stringify({
            ...validConfig,
            rewardsByDay: [[{ kind: 'physical' }], ...allRewards.slice(1)],
        }),
        JSON.stringify({
            ...validConfig,
            rewardsByDay: [
                [...allRewards[0], ...allRewards[0]],
                ...allRewards.slice(1),
            ],
        }),
    ]) {
        assert.equal(
            getEnabledAdventCampaign({
                GREDICE_ADVENT_2026_ENABLED: 'true',
                GREDICE_ADVENT_2026_CONFIG: invalid,
            }),
            null,
        );
    }
});

test('2026 reward manifest awards wrapped boxes and reserves larger sunflower rewards for selected days', () => {
    const existing = {
        ...sampleManifest,
        rewardsByDay: sampleManifest.rewardsByDay.map((rewards, index) =>
            index === 10 || index === 16 ? allRewards[index] : rewards,
        ),
    };
    const sample = getEnabledAdventCampaign({
        GREDICE_ADVENT_2026_ENABLED: 'true',
        GREDICE_ADVENT_2026_CONFIG: JSON.stringify(existing),
    });
    assert.ok(sample);
    assert.deepEqual(sample, sampleManifest);
    assert.deepEqual(
        sample.rewardsByDay.flatMap((rewards, index) =>
            rewards.every(
                (reward) =>
                    reward.kind === 'inventory' &&
                    reward.entityTypeName === 'block' &&
                    isAdventGiftBoxEntityId(reward.entityId),
            )
                ? [index + 1]
                : [],
        ),
        [4, 9, 11, 15, 17, 21],
    );
    assert.deepEqual(
        sample.rewardsByDay.flatMap((rewards, index) =>
            rewards.some(
                (reward) =>
                    reward.kind === 'sunflowers' && reward.amount === 200,
            )
                ? [index + 1]
                : [],
        ),
        [6, 12, 18],
    );
    assert.ok(
        sample.rewardsByDay[23]?.some(
            (reward) => reward.kind === 'sunflowers' && reward.amount === 1000,
        ),
    );
});

test('configured Outlet coupon days grant the same separate coupon alongside one random gift', () => {
    const sample = parseAdventCampaignConfig(JSON.stringify(sampleManifest));
    assert.ok(sample);
    const couponDay = resolveAdventCampaignRewards(
        sample,
        1,
        new Date(secondMidnight),
    );
    assert.equal(couponDay.length, 2);
    assert.equal(couponDay[0].kind, 'sunflowers');
    assert.deepEqual(couponDay[1], {
        kind: 'outlet-seedling-coupon',
        discountPercent: 25,
        title: '25 % popusta na Outlet presadnice',
        expiresAt: '2027-06-01T22:00:00.000Z',
    });
    const ordinaryDay = resolveAdventCampaignRewards(
        sample,
        2,
        new Date(secondMidnight),
    );
    assert.equal(ordinaryDay.length, 1);
    assert.equal(ordinaryDay[0].kind, 'sunflowers');

    for (const invalid of [
        { ...sampleManifest, outletCouponDays: [1, 1] },
        { ...sampleManifest, outletCouponDays: [25] },
        {
            ...sampleManifest,
            rewardsByDay: [
                [allRewards[0][0], couponDay[1]],
                ...allRewards.slice(1),
            ],
        },
    ]) {
        assert.equal(parseAdventCampaignConfig(JSON.stringify(invalid)), null);
    }
});

test('Zagreb midnight is authoritative at opening, rollover, the last day and year boundary', () => {
    for (const [timestamp, expected] of [
        ['2026-11-30T22:59:59.999Z', ['upcoming', null, firstMidnight]],
        [firstMidnight, ['active', 1, secondMidnight]],
        [secondMidnight, ['active', 2, thirdMidnight]],
        [lastMidnight, ['active', 24, null]],
        [christmasMidnight, ['active', null, null]],
        [afterAdvent, ['closed', null, null]],
        ['2027-01-01T00:00:00.000Z', ['closed', null, null]],
    ] satisfies [string, unknown[]][]) {
        const { status, today, nextOpensAt } = getAdventCampaignOverview(
            campaign,
            new Date(timestamp),
        );
        assert.deepEqual([status, today, nextOpensAt], expected);
    }
    const selected = resolveAdventCampaignRewards(
        campaign,
        1,
        new Date(firstMidnight),
    );
    assert.equal(selected.length, 1);
    const [winner] = selected;
    assert.ok(winner?.kind === 'sunflowers');
    assert.ok(
        allRewards[0].some((variant) => variant.amount === winner.amount),
    );
});

test('only the preceding door overlaps today and the last door stays open on Christmas Day', () => {
    for (const [timestamp, availableDays] of [
        [firstMidnight, [1]],
        [secondMidnight, [1, 2]],
        [thirdMidnight, [2, 3]],
        [lastMidnight, [23, 24]],
        [christmasMidnight, [24]],
        ['2026-12-25T22:59:59.999Z', [24]],
        [afterAdvent, []],
    ] satisfies [string, number[]][]) {
        const now = new Date(timestamp);
        const { days } = getAdventCampaignStatus(campaign, now, {
            receipts: [],
            physicalGiftEarned: false,
        });
        assert.deepEqual(
            days
                .filter(({ status }) => status === 'available')
                .map(({ day }) => day),
            availableDays,
        );
        for (const { day } of days) {
            if (availableDays.includes(day)) {
                assert.equal(
                    resolveAdventCampaignRewards(campaign, day, now).length,
                    1,
                );
            } else {
                assert.throws(
                    () => resolveAdventCampaignRewards(campaign, day, now),
                    AdventDayUnavailableError,
                );
            }
        }
    }
});

type Dependencies = NonNullable<Parameters<typeof createOccasionsRoutes>[0]>;
function makeApp(overrides: Partial<Dependencies> = {}, isTemporary = false) {
    return apiTestApp(
        createOccasionsRoutes({
            getEnabledAdventCampaign: () => campaign,
            getAdventCalendar2025Status: async () =>
                assert.fail('Unexpected historical read'),
            getAdventCampaignProgress: async () =>
                assert.fail('Unexpected receipt read'),
            openAdventCampaignDay: async () => assert.fail('Unexpected grant'),
            getNewYearFireworksStartedAt: async () =>
                assert.fail('Unexpected New Year read'),
            getNewYearRecap: async () => assert.fail('Unexpected recap read'),
            startNewYearFireworks: async () =>
                assert.fail('Unexpected New Year start'),
            authValidator: () => async (context, next) => {
                context.set('authContext', {
                    accountId,
                    userId: 'fixture',
                    user: {
                        id: 'fixture',
                        accountIds: [accountId],
                        isTemporary,
                        role: 'user',
                    },
                });
                await next();
            },
            now: () => new Date(secondMidnight),
            ...overrides,
        }),
    );
}
function post(body: unknown) {
    return {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    };
}

const receipt = {
    campaignId: ADVENT_2026_CALENDAR_ID,
    day: 1,
    openedAt: firstMidnight,
    rewards: [{ kind: 'sunflowers' as const, amount: 1 }],
};

test('enabled discovery exposes no future reward catalogue, and disabled routes bypass auth and storage', async () => {
    const active = await makeApp().request('/advent/active');
    assert.equal(active.status, 200);
    assert.equal(active.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await active.json(), {
        campaign: getAdventCampaignOverview(campaign, new Date(secondMidnight)),
    });

    const disabled = makeApp({
        getEnabledAdventCampaign: () => null,
        authValidator: () => async () =>
            assert.fail('Unexpected authentication'),
    });
    assert.deepEqual(await (await disabled.request('/advent/active')).json(), {
        campaign: null,
    });
    for (const response of [
        await disabled.request(
            `${campaignPath}?expectedAccountId=${accountId}`,
        ),
        await disabled.request(
            `${campaignPath}/open`,
            post({ day: 1, expectedAccountId: accountId }),
        ),
    ]) {
        assert.equal(response.status, 404);
        assert.equal(
            response.headers.get('Cache-Control'),
            'private, no-store',
        );
    }
});

test('only the authenticated expected registered account can read and grant', async () => {
    const unauthenticated = makeApp({
        authValidator: () => async (context) =>
            context.text('Unauthorized', 401),
    });
    assert.equal(
        (
            await unauthenticated.request(
                `${campaignPath}?expectedAccountId=${accountId}`,
            )
        ).status,
        401,
    );
    assert.equal(
        (
            await unauthenticated.request(
                `${campaignPath}/open`,
                post({ day: 1, expectedAccountId: accountId }),
            )
        ).status,
        401,
    );
    const temporary = makeApp({}, true);
    assert.equal(
        (
            await temporary.request(
                `${campaignPath}?expectedAccountId=${accountId}`,
            )
        ).status,
        403,
    );
    assert.equal(
        (
            await temporary.request(
                `${campaignPath}/open`,
                post({ day: 1, expectedAccountId: accountId }),
            )
        ).status,
        403,
    );
    const app = makeApp();
    const wrongAccountId = randomUUID();
    assert.equal(
        (
            await app.request(
                `${campaignPath}?expectedAccountId=${wrongAccountId}`,
            )
        ).status,
        409,
    );
    assert.equal(
        (
            await app.request(
                `${campaignPath}/open`,
                post({ day: 1, expectedAccountId: wrongAccountId }),
            )
        ).status,
        409,
    );
    for (const body of [
        { day: 25, expectedAccountId: accountId },
        { day: 1.5, expectedAccountId: accountId },
        { day: 1, expectedAccountId: accountId, rewards: receipt.rewards },
    ]) {
        assert.equal(
            (await app.request(`${campaignPath}/open`, post(body))).status,
            400,
        );
    }
});

test('read filters history by campaign and returns only confirmed rewards', async () => {
    const app = makeApp({
        getAdventCampaignProgress: async (owner, campaignId) => {
            assert.equal(owner, accountId);
            assert.equal(campaignId, ADVENT_2026_CALENDAR_ID);
            return {
                receipts: [
                    receipt,
                    { ...receipt, campaignId: 'calendar-2025', day: 3 },
                ],
                physicalGiftEarned: false,
            };
        },
    });
    const response = await app.request(
        `${campaignPath}?expectedAccountId=${accountId}`,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    const status = getAdventCampaignStatus(campaign, new Date(secondMidnight), {
        receipts: [receipt],
        physicalGiftEarned: false,
    });
    assert.deepEqual(await response.json(), { accountId, ...status });
    assert.deepEqual(
        status.days.slice(0, 3).map((day) => [day.status, day.receipt]),
        [
            ['opened', receipt],
            ['available', null],
            ['future', null],
        ],
    );
    assert.equal(status.openedCount, 1);
    assert.deepEqual(status.finalReward, { status: 'eligible' });
});

test('only the persisted full-calendar physical gift is earned; a missed day makes an account ineligible', () => {
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(firstMidnight), [], false),
        { status: 'eligible' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(secondMidnight), [], false),
        { status: 'eligible' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(thirdMidnight), [], false),
        { status: 'not_eligible' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(secondMidnight), [1], false),
        { status: 'eligible' },
    );
    const allDays = Array.from({ length: 24 }, (_, index) => index + 1);
    assert.deepEqual(
        getAdventFinalRewardStatus(
            new Date(christmasMidnight),
            allDays.slice(0, -1),
            false,
        ),
        { status: 'eligible' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(
            new Date(afterAdvent),
            allDays.slice(0, -1),
            false,
        ),
        { status: 'not_eligible' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(afterAdvent), allDays, true),
        { status: 'earned' },
    );
    assert.deepEqual(
        getAdventFinalRewardStatus(new Date(afterAdvent), [24], false),
        { status: 'not_eligible' },
    );
});

test('grant uses the locked clock and a saved receipt can replay after its window', async () => {
    const invalid = makeApp({
        now: () => new Date(thirdMidnight),
        openAdventCampaignDay: async ({ clock, resolveRewards }) => {
            assert.ok(clock);
            await resolveRewards({ now: clock(), openedDays: [] });
            return assert.fail('Unavailable reward resolved');
        },
    });
    const expired = await invalid.request(
        `${campaignPath}/open`,
        post({ day: 1, expectedAccountId: accountId }),
    );
    assert.equal(expired.status, 409);
    assert.equal((await expired.json()).code, 'ADVENT_DAY_UNAVAILABLE');
    const existing = makeApp({
        now: () => new Date(thirdMidnight),
        openAdventCampaignDay: async ({ day, accountId: owner }) => {
            assert.equal(day, 1);
            assert.equal(owner, accountId);
            return {
                receipt,
                replayed: true,
                openedDays: [1],
                physicalGiftEarned: false,
            };
        },
    });
    const response = await existing.request(
        `${campaignPath}/open`,
        post({ day: 1, expectedAccountId: accountId }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        accountId,
        receipt,
        replayed: true,
        finalReward: { status: 'eligible' },
    });
});

test('historical calendar rejects an account mismatch before loading private history', async () => {
    const app = makeApp();
    const response = await app.request(
        `/advent/calendar-2025?expectedAccountId=${randomUUID()}`,
    );
    assert.equal(response.status, 409);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await response.json()).code, 'ADVENT_ACCOUNT_CHANGED');
});
