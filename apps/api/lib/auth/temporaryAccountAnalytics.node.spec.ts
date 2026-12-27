import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from '../http/apiRouteTestUtils';
import * as auth from './auth';

test('guest creation and verified promotion use one private analytics identity', async (t) => {
    const userId = randomUUID();
    const email = 'guest@example.test';
    const guest = {
        id: userId,
        userName: email,
        accounts: [{ accountId: 'garden' }],
        isTemporary: true,
        usersLogins: [
            {
                id: 1,
                loginType: 'password',
                loginId: email,
                loginData: '{"isVerified":true}',
            },
        ],
    };
    const captured: {
        distinctId: string;
        event: string;
        properties: Record<string, unknown>;
    }[] = [];
    const stages: unknown[] = [];
    let allowed = true;
    let analyticsUnavailable = false;
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            recordAcquisitionOnce: async (
                id: string,
                stage: string,
                source: unknown,
            ) => {
                assert.equal(id, userId);
                stages.push([stage, source]);
            },
            createTemporaryUserAndAccount: async () => ({
                userId,
                accountId: 'garden',
            }),
            getUser: async () => guest,
            getUserWithLogins: async () => guest,
            loginSuccessful: async () => undefined,
            promoteTemporaryUser: async () => {
                guest.isTemporary = false;
            },
            touchTemporaryUserActivity: async () => undefined,
        },
    });
    t.mock.module(new URL('./auth.ts', import.meta.url), {
        exports: {
            ...auth,
            verifyAccessJwt: async (token: string) =>
                token === 'verification'
                    ? { result: { payload: { sub: email } } }
                    : {
                          result: {
                              payload: {
                                  sub: userId,
                                  gredice: {
                                      userName: email,
                                      role: 'user',
                                      accountIds: ['garden'],
                                  },
                              },
                          },
                      },
        },
    });
    t.mock.module(new URL('./sessionTokens.ts', import.meta.url), {
        exports: {
            issueSessionTokens: async () => ({
                accessToken: 'test-token',
                refreshToken: 'test-refresh',
            }),
            revokeSessionToken: async () => undefined,
        },
    });
    t.mock.module(new URL('./temporaryAccountRateLimit.ts', import.meta.url), {
        exports: {
            temporaryAccountClientAddress: () => 'test',
            temporaryAccountRateLimitAllows: async () => allowed,
            temporaryAccountRateLimitRetryAfterSeconds: 30,
        },
    });
    t.mock.module(new URL('../posthog-server.ts', import.meta.url), {
        exports: {
            getPostHogClient: async () => ({
                capture: (payload: (typeof captured)[number]) => {
                    if (analyticsUnavailable)
                        throw new Error('test analytics unavailable');
                    captured.push(payload);
                },
            }),
        },
    });
    const { default: routes } = await import(
        '../../app/api/_handlers/authRoutes'
    );
    const app = apiTestApp(routes, '/api/auth');
    const guestRoute = '/api/auth/temporary';
    assert.equal(
        (await app.request(guestRoute, { method: 'POST' })).status,
        201,
    );
    allowed = false;
    assert.equal(
        (await app.request(guestRoute, { method: 'POST' })).status,
        429,
    );
    assert.equal(
        (
            await app.request(guestRoute, {
                method: 'POST',
                headers: { cookie: 'gredice_session=test-token' },
            })
        ).status,
        200,
    );
    const attach = (touch: string, headers: Record<string, string> = {}) =>
        app.request('/api/auth/acquisition', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                origin: 'https://vrt.gredice.com',
                cookie: 'gredice_session=test-token',
                ...headers,
            },
            body: JSON.stringify({ touch }),
        });
    assert.equal(
        (await attach('tomato.organic', { origin: 'https://example.test' }))
            .status,
        403,
    );
    assert.equal((await attach('tomato.organic', { dnt: '1' })).status, 403);
    assert.equal((await attach('tomato.organic', { cookie: '' })).status, 401);
    assert.equal((await attach('tomato.organic?email=private')).status, 400);
    assert.equal((await attach('tomato.organic')).status, 204);
    const verify = () =>
        app.request('/api/auth/verify-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: 'verification' }),
        });
    assert.equal((await verify()).status, 200);
    assert.equal((await verify()).status, 200);
    assert.deepEqual(
        captured.map((item) => item.event),
        ['temporary_account_created', 'temporary_account_promoted'],
    );
    assert.deepEqual(stages, [
        [
            'entry',
            { content_id: 'tomato', page_group: 'plants', channel: 'organic' },
        ],
        ['registered', undefined],
    ]);
    assert.equal(captured[0].distinctId, captured[1].distinctId);
    assert.doesNotMatch(JSON.stringify(captured), new RegExp(userId));
    assert.ok(!JSON.stringify(captured).includes(email));
    assert.deepEqual(
        captured.map((item) => item.properties),
        [
            {
                $geoip_disable: true,
                $process_person_profile: false,
                deployment_environment: process.env.VERCEL_ENV ?? 'local',
            },
            {
                $geoip_disable: true,
                $process_person_profile: false,
                deployment_environment: process.env.VERCEL_ENV ?? 'local',
                provider: 'password',
            },
        ],
    );
    allowed = true;
    analyticsUnavailable = true;
    const warning = t.mock.method(console, 'warn', () => undefined);
    assert.equal(
        (await app.request(guestRoute, { method: 'POST' })).status,
        201,
    );
    assert.equal(warning.mock.callCount(), 1);
});
