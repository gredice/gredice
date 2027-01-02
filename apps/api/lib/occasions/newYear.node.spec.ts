import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { type NewYearRecap, newYearCelebration } from '@gredice/js/newYear';
import { createOccasionsRoutes } from '../../app/api/_handlers/occasionsRoutes';
import { documentedRoutes } from '../../app/api/_handlers/routeManifest';
import { apiTestApp } from '../http/apiRouteTestUtils';

type Dependencies = NonNullable<Parameters<typeof createOccasionsRoutes>[0]>;

const accountId = randomUUID();
const userId = 'fixture-user';
const attemptId = randomUUID();
const beforeOpening = new Date('2026-12-31T18:59:59.999Z');
const opening = new Date(newYearCelebration.startsAt);
const lastMoment = new Date('2027-01-07T18:59:59.999Z');
const closing = new Date(newYearCelebration.endsAt);
const recap: NewYearRecap = {
    year: 2026,
    memberSince: '2025-04-12T08:00:00.000Z',
    topPlant: { name: 'Rajčica', count: 12 },
    busiestMonth: 5,
    stats: {
        plantsSown: 40,
        plantKinds: 11,
        raisedBeds: 2,
        harvests: 9,
        waterings: 30,
        weedings: 4,
        careTasks: 61,
        deliveries: 3,
        pickups: 1,
        photos: 25,
        sunflowersEarned: 4200,
        activeDays: 120,
        longestStreak: 14,
        blocksPlaced: 70,
        achievements: 8,
        adventDays: 24,
        suncokretQuestions: null,
        gardenLikes: 0,
        communityEdits: 1,
    },
};

function makeApp(
    overrides: Partial<Dependencies> = {},
    { isTemporary = false }: { isTemporary?: boolean } = {},
) {
    return apiTestApp(
        createOccasionsRoutes({
            getEnabledAdventCampaign: () => null,
            getAdventCalendar2025Status: async () =>
                assert.fail('Unexpected Advent read'),
            getAdventCampaignProgress: async () =>
                assert.fail('Unexpected Advent read'),
            openAdventCampaignDay: async () => assert.fail('Unexpected grant'),
            getNewYearFireworksStartedAt: async () =>
                assert.fail('Unexpected status read'),
            getNewYearRecap: async () => assert.fail('Unexpected recap read'),
            startNewYearFireworks: async () => assert.fail('Unexpected start'),
            authValidator: (roles) => async (context, next) => {
                assert.deepEqual(roles, ['user', 'admin']);
                context.set('authContext', {
                    accountId,
                    userId,
                    user: {
                        id: userId,
                        accountIds: [accountId],
                        isTemporary,
                        role: 'user',
                    },
                });
                await next();
            },
            now: () => opening,
            ...overrides,
        }),
    );
}

function start(body: unknown = { attemptId }, cookie?: string) {
    return {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
    };
}

async function assertRefused(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    const body = await response.json();
    assert.equal(body.code, code);
    assert.equal(typeof body.message, 'string');
}

test('status follows the server clock and reports the saved start of this user', async () => {
    for (const [now, startedAt, open] of [
        [beforeOpening, null, false],
        [opening, null, true],
        [lastMoment, opening, true],
        [closing, opening, false],
    ] as const) {
        const reads: unknown[] = [];
        const response = await makeApp({
            now: () => now,
            getNewYearFireworksStartedAt: async (key) => {
                reads.push(key);
                return startedAt;
            },
        }).request('/new-year');

        assert.equal(response.status, 200);
        assert.equal(
            response.headers.get('Cache-Control'),
            'private, no-store',
        );
        assert.deepEqual(await response.json(), {
            serverTime: now.toISOString(),
            open,
            startedAt: startedAt?.toISOString() ?? null,
        });
        assert.deepEqual(reads, [
            { celebrationId: newYearCelebration.id, userId },
        ]);
    }
});

test('starts the fireworks once inside the window, for temporary users too', async () => {
    for (const isTemporary of [false, true]) {
        for (const now of [opening, lastMoment]) {
            const starts: unknown[] = [];
            const response = await makeApp(
                {
                    now: () => now,
                    startNewYearFireworks: async (input) => {
                        starts.push(input);
                        return { status: 'started', startedAt: now };
                    },
                },
                { isTemporary },
            ).request('/new-year/start', start());

            assert.equal(response.status, 200);
            assert.equal(
                response.headers.get('Cache-Control'),
                'private, no-store',
            );
            assert.deepEqual(await response.json(), {
                startedAt: now.toISOString(),
            });
            assert.deepEqual(starts, [
                {
                    accountId,
                    attemptId,
                    celebrationId: newYearCelebration.id,
                    now,
                    userId,
                },
            ]);
        }
    }
});

test('replays the same attempt and refuses another one', async () => {
    const replay = await makeApp({
        now: () => lastMoment,
        startNewYearFireworks: async () => ({
            status: 'replayed',
            startedAt: opening,
        }),
    }).request('/new-year/start', start());
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), {
        startedAt: opening.toISOString(),
    });

    await assertRefused(
        await makeApp({
            now: () => lastMoment,
            startNewYearFireworks: async () => ({
                status: 'already-started',
                startedAt: opening,
            }),
        }).request('/new-year/start', start({ attemptId: randomUUID() })),
        409,
        'NEW_YEAR_ALREADY_STARTED',
    );
});

test('does not start before opening or after closing', async () => {
    for (const now of [beforeOpening, closing]) {
        await assertRefused(
            await makeApp({ now: () => now }).request(
                '/new-year/start',
                start(),
            ),
            403,
            'NEW_YEAR_NOT_OPEN',
        );
    }
});

test('an impersonated session cannot use up the show', async () => {
    for (const cookie of [
        'gredice_impersonating=1',
        'gredice_impersonation_refresh=saved-admin-session',
    ]) {
        await assertRefused(
            await makeApp().request(
                '/new-year/start',
                start(undefined, cookie),
            ),
            403,
            'NEW_YEAR_IMPERSONATED',
        );
    }
});

test('refuses a start without one valid attempt id', async () => {
    for (const body of [
        {},
        { attemptId: 'not-a-uuid' },
        { attemptId, userId: 'someone-else' },
    ]) {
        const response = await makeApp().request(
            '/new-year/start',
            start(body),
        );
        assert.equal(response.status, 400);
    }
});

test('recap is private, belongs to the signed-in user and has no time gate', async () => {
    for (const [now, isTemporary] of [
        [beforeOpening, false],
        [opening, true],
        [closing, false],
    ] as const) {
        const reads: unknown[] = [];
        const response = await makeApp(
            {
                now: () => now,
                getNewYearRecap: async (input) => {
                    reads.push(input);
                    return recap;
                },
            },
            { isTemporary },
        ).request('/new-year/recap');

        assert.equal(response.status, 200);
        assert.equal(
            response.headers.get('Cache-Control'),
            'private, no-store',
        );
        assert.deepEqual(await response.json(), recap);
        assert.deepEqual(reads, [{ accountId, userId, year: 2026 }]);
    }
});

test('every New Year route needs a signed-in user', async () => {
    const app = apiTestApp(createOccasionsRoutes());
    for (const response of [
        await app.request('/new-year'),
        await app.request('/new-year/start', start()),
        await app.request('/new-year/recap'),
    ]) {
        assert.equal(response.status, 401);
    }
});

test('the route files serve the documented methods', async () => {
    const documented = documentedRoutes.occasions
        .filter(({ path }) => path.startsWith('/new-year'))
        .map(({ method, path }) => `${method} ${path}`);
    assert.deepEqual(documented, [
        'get /new-year',
        'post /new-year/start',
        'get /new-year/recap',
    ]);

    const [status, startRoute, recapRoute] = await Promise.all([
        import('../../app/api/occasions/new-year/route'),
        import('../../app/api/occasions/new-year/start/route'),
        import('../../app/api/occasions/new-year/recap/route'),
    ]);
    assert.equal(typeof status.GET, 'function');
    assert.equal(typeof startRoute.POST, 'function');
    assert.equal(typeof recapRoute.GET, 'function');
});
