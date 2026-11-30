import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createOccasionsRoutes } from '../../app/api/[...route]/occasionsRoutes';
import {
    ADVENT_2026_CALENDAR_ID,
    AdventDayUnavailableError,
    getAdventCampaignOverview,
    getAdventCampaignStatus,
    getEnabledAdventCampaign,
    parseAdventCampaignConfig,
    resolveAdventCampaignRewards,
} from './adventCampaign';

const accountId = randomUUID();
const campaignPath = `/advent/campaigns/${ADVENT_2026_CALENDAR_ID}`;
const firstMidnight = '2026-11-30T23:00:00.000Z';
const secondMidnight = '2026-12-01T23:00:00.000Z';
const lastMidnight = '2026-12-23T23:00:00.000Z';
const afterAdvent = '2026-12-24T23:00:00.000Z';
const allRewards = Array.from({ length: 24 }, () => [
    { kind: 'sunflowers', amount: 1 },
]);
const validConfig = {
    rulesUrl: 'https://www.gredice.com/legalno/natjecaji/advent-2026',
    rewardsByDay: allRewards,
};
const configString = JSON.stringify(validConfig);
const campaign = parseAdventCampaignConfig(configString);
assert.ok(campaign);

test('activates only on an explicit true flag and a complete digital manifest', () => {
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
    assert.deepEqual(
        getEnabledAdventCampaign({
            GREDICE_ADVENT_2026_ENABLED: 'true',
            GREDICE_ADVENT_2026_CONFIG: configString,
        }),
        campaign,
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

test('Zagreb midnight is authoritative at opening, rollover, the last day and year boundary', () => {
    for (const [timestamp, expected] of [
        ['2026-11-30T22:59:59.999Z', ['upcoming', null, firstMidnight]],
        [firstMidnight, ['active', 1, secondMidnight]],
        [secondMidnight, ['active', 2, '2026-12-02T23:00:00.000Z']],
        [lastMidnight, ['active', 24, null]],
        [afterAdvent, ['closed', null, null]],
        ['2027-01-01T00:00:00.000Z', ['closed', null, null]],
    ] satisfies [string, unknown[]][]) {
        const { status, today, nextOpensAt } = getAdventCampaignOverview(
            campaign,
            new Date(timestamp),
        );
        assert.deepEqual([status, today, nextOpensAt], expected);
    }
    assert.deepEqual(
        resolveAdventCampaignRewards(campaign, 1, new Date(firstMidnight)),
        allRewards[0],
    );
    assert.throws(
        () =>
            resolveAdventCampaignRewards(campaign, 1, new Date(secondMidnight)),
        AdventDayUnavailableError,
    );
    assert.throws(
        () => resolveAdventCampaignRewards(campaign, 24, new Date(afterAdvent)),
        AdventDayUnavailableError,
    );
});

type Dependencies = NonNullable<Parameters<typeof createOccasionsRoutes>[0]>;
function makeApp(overrides: Partial<Dependencies> = {}, isTemporary = false) {
    return createOccasionsRoutes({
        getEnabledAdventCampaign: () => campaign,
        getAdventCampaignReceipts: async () =>
            assert.fail('Unexpected receipt read'),
        openAdventCampaignDay: async () => assert.fail('Unexpected grant'),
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
    });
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
        getAdventCampaignReceipts: async (owner, campaignId) => {
            assert.equal(owner, accountId);
            assert.equal(campaignId, ADVENT_2026_CALENDAR_ID);
            return [
                receipt,
                { ...receipt, campaignId: 'calendar-2025', day: 3 },
            ];
        },
    });
    const response = await app.request(
        `${campaignPath}?expectedAccountId=${accountId}`,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    const status = getAdventCampaignStatus(campaign, new Date(secondMidnight), [
        receipt,
    ]);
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
    assert.deepEqual(status.finalReward, { status: 'not_offered' });
});

test('grant uses the locked clock and a saved receipt can replay after its window', async () => {
    const invalid = makeApp({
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
        openAdventCampaignDay: async ({ day, accountId: owner }) => {
            assert.equal(day, 1);
            assert.equal(owner, accountId);
            return { receipt, replayed: true };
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
    });
});
