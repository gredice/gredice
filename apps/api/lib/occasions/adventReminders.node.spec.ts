import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAdventReminderRoutes } from '../../app/api/_handlers/adventReminderRoutes';
import { apiTestApp } from '../http/apiRouteTestUtils';
import { notificationPreferenceUpdateSchema } from '../notifications/notificationPreferences';
import sampleManifest from './advent2026.rewardSchedule.json';
import {
    ADVENT_2026_CALENDAR_ID,
    parseAdventCampaignConfig,
} from './adventCampaign';
import { getAdventReminderWindow } from './adventReminderPolicy';
import { runAdventReminderDispatch } from './adventReminders';

const accountId = randomUUID();
const userId = randomUUID();
const campaignId = ADVENT_2026_CALENDAR_ID;
const campaign = parseAdventCampaignConfig(JSON.stringify(sampleManifest));
assert.ok(campaign);
const now = new Date('2026-12-01T10:00:00Z');
const preferences = {
    enabled: true,
    channel: 'in_app',
    minuteOfDay: 18 * 60,
    timeZone: 'Europe/Zagreb',
} as const;

type RouteDependencies = NonNullable<
    Parameters<typeof createAdventReminderRoutes>[0]
>;
function route(overrides: Partial<RouteDependencies> = {}) {
    return apiTestApp(
        createAdventReminderRoutes({
            authValidator: () => async (context, next) => {
                context.set('authContext', {
                    accountId,
                    userId,
                    user: {
                        id: userId,
                        accountIds: [accountId],
                        isTemporary: false,
                        role: 'user',
                    },
                });
                await next();
            },
            getCampaign: () => campaign,
            getSettings: async (resolvedAccountId, resolvedCampaignId) => {
                assert.equal(resolvedAccountId, accountId);
                assert.equal(resolvedCampaignId, campaignId);
                return { ...preferences, enabled: false };
            },
            hasPush: async (target) => {
                assert.deepEqual(target, { accountId, userId });
                return false;
            },
            saveSettings: async (target, settings, clockTime) => {
                assert.deepEqual(target, { accountId, userId, campaignId });
                assert.deepEqual(clockTime, now);
                return { ok: true, settings };
            },
            clock: () => now,
            ...overrides,
        }),
    );
}

function put(app: ReturnType<typeof route>, request: unknown) {
    return app.request(`/${campaignId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
    });
}

test('reminder settings are private, off by default, and tied to the selected account', async () => {
    const app = route();
    const get = await app.request(
        `/${campaignId}?expectedAccountId=${accountId}`,
    );
    assert.equal(get.status, 200);
    assert.equal(get.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await get.json(), {
        settings: { ...preferences, enabled: false },
        pushAvailable: false,
        canEnable: true,
    });
    assert.equal(
        (
            await put(app, {
                expectedAccountId: randomUUID(),
                settings: preferences,
            })
        ).status,
        409,
    );
    const saved = await put(app, {
        expectedAccountId: accountId,
        settings: preferences,
    });
    assert.deepEqual(await saved.json(), { settings: preferences });
    assert.equal(
        (
            await put(app, {
                expectedAccountId: accountId,
                settings: { ...preferences, channel: 'email' },
            })
        ).status,
        400,
    );
    assert.equal(
        (
            await put(app, {
                expectedAccountId: accountId,
                settings: { ...preferences, timeZone: 'missing/zone' },
            })
        ).status,
        400,
    );
    assert.equal(
        (
            await put(app, {
                expectedAccountId: accountId,
                settings: { ...preferences, minuteOfDay: 1440 },
            })
        ).status,
        400,
    );
});

test('flag-off and unauthenticated requests cannot read or save preferences, and closed settings permit opt-out only', async () => {
    const unexpected = () => assert.fail('Unexpected reminder access');
    const disabled = route({
        getCampaign: () => null,
        getSettings: unexpected,
        saveSettings: unexpected,
    });
    assert.equal(
        (
            await disabled.request(
                `/${campaignId}?expectedAccountId=${accountId}`,
            )
        ).status,
        404,
    );
    assert.equal(
        (
            await put(disabled, {
                expectedAccountId: accountId,
                settings: preferences,
            })
        ).status,
        404,
    );
    const unauthorized = route({
        authValidator: () => async (context) =>
            context.text('Unauthorized', 401),
        getSettings: unexpected,
    });
    assert.equal(
        (
            await unauthorized.request(
                `/${campaignId}?expectedAccountId=${accountId}`,
            )
        ).status,
        401,
    );
    const closed = route({
        clock: () => new Date('2026-12-24T23:00:00Z'),
        saveSettings: async (_target, settings) => ({ ok: true, settings }),
    });
    assert.equal(
        (
            await put(closed, {
                expectedAccountId: accountId,
                settings: preferences,
            })
        ).status,
        409,
    );
    assert.equal(
        (
            await put(closed, {
                expectedAccountId: accountId,
                settings: { ...preferences, enabled: false },
            })
        ).status,
        200,
    );
});

test('ordinary notification preferences cannot forge Advent reminder opt-in', () => {
    assert.equal(
        notificationPreferenceUpdateSchema.safeParse({
            scope: 'account',
            category: `advent_reminder:${campaignId}`,
            enabled: true,
            channel: 'push',
        }).success,
        false,
    );
});

test('the worker reads or sends nothing if no active campaign window exists', async () => {
    const unexpected = () => assert.fail('Unexpected reminder processing');
    const result = await runAdventReminderDispatch({
        clock: () => now,
        getWindow: () => null,
        getDue: unexpected,
        enqueue: unexpected,
        send: unexpected,
    });
    assert.deepEqual(result, { queued: 0, failed: 0, push: null });
});

test('a failed reminder enqueue logs its safe nested database code and continues', async (t) => {
    const logError = t.mock.method(console, 'error', () => {});
    const dispatchWindow = {
        campaignId,
        day: 1,
        opensAt: new Date('2026-11-30T23:00:00Z'),
        closesAt: new Date('2026-12-01T23:00:00Z'),
    };
    const error = new Error('Failed query with private params', {
        cause: Object.assign(new Error('postgres://credential@secret'), {
            code: '42501',
        }),
    });
    const result = await runAdventReminderDispatch({
        clock: () => now,
        getWindow: () => dispatchWindow,
        getDue: async () => [accountId, randomUUID()],
        enqueue: async (target) => {
            if (target.accountId === accountId) throw error;
            return true;
        },
        send: async () => ({
            accepted: 0,
            candidates: 0,
            configured: true,
            failed: 0,
            invalidated: 0,
            retried: 0,
            skipped: 0,
        }),
    });
    assert.equal(result.queued, 1);
    assert.equal(result.failed, 1);
    assert.deepEqual(
        logError.mock.calls.map(({ arguments: args }) => args),
        [
            [
                'Advent reminder could not be queued',
                {
                    campaignId,
                    day: 1,
                    error: { code: '42501', kind: 'error', name: 'Error' },
                },
            ],
        ],
    );
});

test('reminders target only the scheduled door, including when a grace door is open', (t) => {
    const previousEnabled = process.env.GREDICE_ADVENT_2026_ENABLED;
    const previousConfig = process.env.GREDICE_ADVENT_2026_CONFIG;
    t.after(() => {
        if (previousEnabled === undefined)
            delete process.env.GREDICE_ADVENT_2026_ENABLED;
        else process.env.GREDICE_ADVENT_2026_ENABLED = previousEnabled;
        if (previousConfig === undefined)
            delete process.env.GREDICE_ADVENT_2026_CONFIG;
        else process.env.GREDICE_ADVENT_2026_CONFIG = previousConfig;
    });
    process.env.GREDICE_ADVENT_2026_ENABLED = 'false';
    process.env.GREDICE_ADVENT_2026_CONFIG = JSON.stringify(sampleManifest);
    assert.equal(getAdventReminderWindow(now), null);
    process.env.GREDICE_ADVENT_2026_ENABLED = 'true';
    const firstWindow = getAdventReminderWindow(now);
    assert.equal(firstWindow?.day, 1);
    assert.equal(
        firstWindow?.closesAt.toISOString(),
        '2026-12-01T23:00:00.000Z',
    );
    assert.equal(
        getAdventReminderWindow(new Date('2026-12-01T23:00:00Z'))?.day,
        2,
    );
    assert.equal(
        getAdventReminderWindow(new Date('2026-12-24T23:00:00Z')),
        null,
    );
});
