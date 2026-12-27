import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from '../http/apiRouteTestUtils';

test('account auth diagnostics omit addresses from requests, tokens, and errors', async (t) => {
    const missingEmail = 'missing-user@example.test';
    const oauthEmail = 'oauth-only@example.test';
    const passwordEmail = 'password-user@example.test';
    const failureEmail = 'lookup-failure@example.test';
    const password = 'synthetic-new-password';
    const previousSigningSecret = process.env.GREDICE_JWT_SIGN_SECRET;
    process.env.GREDICE_JWT_SIGN_SECRET = randomBytes(32).toString('base64');
    t.after(() => {
        if (previousSigningSecret === undefined) {
            delete process.env.GREDICE_JWT_SIGN_SECRET;
        } else {
            process.env.GREDICE_JWT_SIGN_SECRET = previousSigningSecret;
        }
    });

    const users = new Map([
        [
            oauthEmail,
            {
                id: 'oauth-user',
                userName: oauthEmail,
                usersLogins: [
                    { id: 21, loginId: oauthEmail, loginType: 'google' },
                ],
            },
        ],
        [
            passwordEmail,
            {
                id: 'password-user',
                userName: passwordEmail,
                usersLogins: [
                    { id: 42, loginId: passwordEmail, loginType: 'password' },
                ],
            },
        ],
    ]);
    const addPasswordLogin = t.mock.fn(async () => undefined);
    const updatePassword = t.mock.fn(async () => undefined);
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getUser: async () => undefined,
            getUserWithLogins: async (email: string) => {
                if (email === failureEmail) {
                    throw new Error(`Storage lookup failed for ${email}`);
                }
                return users.get(email);
            },
            getUserWithLoginsByLogin: async () => null,
            createUserPasswordLogin: addPasswordLogin,
            changePassword: updatePassword,
        },
    });
    t.mock.module(new URL('../posthog-server.ts', import.meta.url), {
        exports: {
            getPostHogClient: async () => ({ capture: () => undefined }),
        },
    });
    const { createJwt } = await import('./auth');
    const { default: routes } = await import(
        '../../app/api/_handlers/authRoutes'
    );
    const app = apiTestApp(routes, '/api/auth');

    const missingToken = await createJwt(missingEmail, '1h');
    const oauthToken = await createJwt(oauthEmail, '1h');
    const passwordToken = await createJwt(passwordEmail, '1h');
    const deletionToken = await createJwt(
        { sub: 'user', accountId: 'account' },
        '72h',
    );
    const expiredToken = await createJwt(passwordEmail, new Date(0));
    const userNotFound = { error: 'User not found' };
    const invalidToken = { error: 'Token is invalid' };
    const passwordChanged = { message: 'Password changed successfully' };
    const missingUserLog = ['debug', 'User does not exist'];
    const invalidTokenLog = ['warn', 'Token is invalid'];

    const cases = [
        ...['send-change-password-email', 'send-verify-email'].map((route) => ({
            name: `${route} for an unknown email`,
            route,
            request: { email: ` ${missingEmail.toUpperCase()} ` },
            status: 404,
            body: userNotFound,
            log: missingUserLog,
        })),
        ...['change-password', 'verify-email'].map((route) => ({
            name: `${route} rejects account deletion links`,
            route,
            request: { token: deletionToken, password },
            status: 400,
            body: invalidToken,
            log: invalidTokenLog,
        })),
        ...['change-password', 'verify-email'].map((route) => ({
            name: `${route} with an expired token containing an email`,
            route,
            request: { token: expiredToken, password },
            status: 400,
            body: invalidToken,
            log: invalidTokenLog,
        })),
        {
            name: 'change password for a missing user',
            route: 'change-password',
            request: { token: missingToken, password },
            status: 404,
            body: userNotFound,
            log: missingUserLog,
        },
        {
            name: 'add a password login to an OAuth account',
            route: 'change-password',
            request: { token: oauthToken, password },
            status: 200,
            body: passwordChanged,
            log: [
                'debug',
                'User password login not found',
                'creating password login...',
            ],
        },
        {
            name: 'update an existing password login',
            route: 'change-password',
            request: { token: passwordToken, password },
            status: 200,
            body: passwordChanged,
            log: ['debug', 'User password login found', 'updating password...'],
        },
        {
            name: 'verify email for a missing user',
            route: 'verify-email',
            request: { token: missingToken },
            status: 400,
            body: invalidToken,
            log: missingUserLog,
        },
        {
            name: 'verify email for a user without a password login',
            route: 'verify-email',
            request: { token: oauthToken },
            status: 400,
            body: invalidToken,
            log: ['debug', 'User login not found'],
        },
        {
            name: 'register a duplicate email',
            route: 'register',
            request: { email: passwordEmail, password },
            status: 400,
            body: { error: 'User already exists' },
            log: ['debug', 'User already exists'],
        },
        {
            name: 'handle a storage error containing the email',
            route: 'send-change-password-email',
            request: { email: failureEmail },
            status: 500,
            body: 'Internal Server Error',
            log: [
                'error',
                'Auth route failed',
                { path: '/send-change-password-email' },
            ],
        },
    ];
    const consoleMethods = [
        'debug',
        'error',
        'info',
        'log',
        'warn',
    ] satisfies (keyof Console)[];

    for (const authCase of cases) {
        await t.test(authCase.name, async (subtest) => {
            const logCalls: unknown[][] = [];
            for (const method of consoleMethods) {
                subtest.mock.method(console, method, (...args: unknown[]) => {
                    logCalls.push([method, ...args]);
                });
            }
            const response = await app.request(`/api/auth/${authCase.route}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(authCase.request),
            });
            assert.equal(response.status, authCase.status);
            assert.deepEqual(
                typeof authCase.body === 'string'
                    ? await response.text()
                    : await response.json(),
                authCase.body,
            );
            assert.deepEqual(logCalls, [authCase.log]);
        });
    }

    assert.deepEqual(
        addPasswordLogin.mock.calls.map((call) => call.arguments),
        [['oauth-user', oauthEmail, password]],
    );
    assert.deepEqual(
        updatePassword.mock.calls.map((call) => call.arguments),
        [[42, password]],
    );
});
