import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from '../http/apiRouteTestUtils';

test('registration and verification keep identity in the email and out of Slack and analytics', async (t) => {
    const original = { ...process.env };
    process.env.GREDICE_JWT_SIGN_SECRET = randomBytes(32).toString('base64');
    process.env.SLACK_BOT_TOKEN = 'fixture';
    t.after(() => {
        process.env = original;
    });

    const email = 'gardener+test@private.example.test';
    const user = {
        id: randomUUID(),
        accounts: [{ accountId: randomUUID() }],
        userName: email,
        displayName: 'Private gardener',
        isTemporary: false,
        usersLogins: [
            {
                id: 1,
                loginId: email,
                loginType: 'password',
                loginData: '{"isVerified":false}',
            },
        ],
    };
    let registered = false;
    let owner = user;
    const changePassword = t.mock.fn(async () => undefined);
    const verifyPasswordLoginOnce = t.mock.fn(async () => 'first');
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            createUserWithPassword: async () => {
                registered = true;
                return user.id;
            },
            getUser: async (id: string) => (id === user.id ? user : null),
            getUserWithLogins: async () => (registered ? owner : null),
            getUserWithLoginsByLogin: async () => null,
            getNotificationSetting: async () => ({
                enabled: 'true',
                integrationType: storage.IntegrationTypes.Slack,
                config: { channelId: 'new-users' },
            }),
            recordAcquisitionOnce: async () => undefined,
            changePassword,
            verifyPasswordLoginOnce,
            loginSuccessful: async () => undefined,
        },
    });
    const slack: unknown[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (_input: unknown, init?: RequestInit) => {
            slack.push(JSON.parse(String(init?.body)));
            return Response.json({ ok: true, ts: '123.456' });
        },
    );
    const capture = t.mock.fn(
        (event: {
            distinctId: string;
            event: string;
            properties: Record<string, unknown>;
        }) => event,
    );
    t.mock.module(new URL('../posthog-server.ts', import.meta.url), {
        exports: {
            getPostHogClient: async () => ({ capture }),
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
    const messages: URL[] = [];
    const send = async (
        recipient: string,
        { confirmLink }: { confirmLink: string },
        userId: string,
    ) => {
        assert.equal(recipient, email);
        assert.equal(userId, user.id);
        messages.push(new URL(confirmLink));
    };
    t.mock.module(new URL('../email/transactional.ts', import.meta.url), {
        exports: {
            sendEmailVerify: send,
            sendResetPassword: send,
            sendWelcome: async (
                _to: string,
                _config: unknown,
                userId: string,
            ) => {
                assert.equal(userId, user.id);
            },
        },
    });

    const { verifyAccessJwt, verifyJwt } = await import('./auth');
    const { default: routes } = await import(
        '../../app/api/_handlers/authRoutes'
    );
    const app = apiTestApp(routes, '/api/auth');
    const post = (name: string, data: Record<string, string>) =>
        app.request(`/api/auth/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        });

    assert.equal(
        (await post('register', { email, password: 'test' })).status,
        201,
    );
    assert.deepEqual(slack, [
        {
            channel: 'new-users',
            text: ':wave: *Novi korisnik*',
            unfurl_links: false,
            unfurl_media: false,
        },
    ]);

    const token = new URLSearchParams(messages[0].hash.slice(1)).get('token');
    assert.ok(token);
    assert.equal((await post('verify-email', { token })).status, 200);
    assert.equal(
        (await post('send-change-password-email', { email })).status,
        200,
    );
    assert.deepEqual(
        messages.map((url) => url.pathname),
        ['/prijava/potvrda-emaila', '/prijava/promjena-zaporke'],
    );
    for (const url of messages) {
        assert.equal(url.search, '');
        assert.match(url.hash, /^#token=.+/);
    }

    const reset = new URLSearchParams(messages[1].hash.slice(1)).get('token');
    assert.ok(reset);
    for (const link of [token, reset]) {
        const { result } = await verifyJwt(link);
        assert.equal(result?.payload.sub, user.id);
        assert.equal(
            Number(result?.payload.exp) - Number(result?.payload.iat),
            3600,
        );
        assert.ok((await verifyAccessJwt(link)).error);
    }
    assert.equal(
        (await post('change-password', { token: reset, password: 'new' }))
            .status,
        200,
    );

    // Registration under the same address after deletion creates a different owner.
    owner = { ...user, id: randomUUID() };
    for (const [action, stale] of [
        ['verify-email', token],
        ['change-password', reset],
    ]) {
        const response = await post(action, {
            token: stale,
            password: 'invalid',
        });
        assert.equal(response.status, 400);
        assert.equal(response.headers.get('set-cookie'), null);
    }
    assert.equal(verifyPasswordLoginOnce.mock.callCount(), 1);
    assert.equal(changePassword.mock.callCount(), 1);

    const events = capture.mock.calls.map((call) => call.arguments[0]);
    assert.deepEqual(
        events.map((item) => item.event),
        [
            'user_signed_up',
            'user_verification_email_sent',
            'user_email_verified',
            'password_reset_requested',
            'password_changed',
        ],
    );
    assert.equal(
        new Set(events.map((item) => item.distinctId)).size,
        events.length,
    );
    for (const { distinctId, properties } of events) {
        assert.notEqual(distinctId, user.id);
        assert.equal(properties.$geoip_disable, true);
        assert.equal(properties.$process_person_profile, false);
        assert.equal('$set' in properties, false);
        assert.equal('$set_once' in properties, false);
    }
    const payload = JSON.stringify(events);
    for (const value of [
        email,
        'private.example.test',
        user.id,
        user.accounts[0].accountId,
        user.displayName,
        token,
        reset,
    ]) {
        assert.ok(!payload.includes(value));
    }
});
