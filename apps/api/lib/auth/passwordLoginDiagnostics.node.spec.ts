import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';

test('password login failure diagnostics omit the supplied email', async (t) => {
    const email = 'login-diagnostics@example.test';
    const blockedUntil = new Date(Date.now() + 60_000);
    const passwordLogin = {
        id: 42,
        loginType: 'password',
        loginId: email,
        loginData: JSON.stringify({
            salt: 'test-salt',
            password: 'other-hash',
        }),
        failedAttempts: 2,
        lastFailedAttempt: null,
    };
    const notFound = { error: 'User not found', errorCode: 'user_not_found' };
    const cases = [
        {
            name: 'missing user',
            logins: undefined,
            response: notFound,
            diagnostic: ['User not found'],
        },
        {
            name: 'missing matching password login',
            logins: [
                { ...passwordLogin, loginType: 'google' },
                { ...passwordLogin, loginId: 'other@example.test' },
            ],
            response: notFound,
            diagnostic: ['User login not found'],
        },
        {
            name: 'blocked login',
            logins: [{ ...passwordLogin, blockedUntil }],
            response: {
                error: 'User blocked',
                errorCode: 'user_blocked',
                blockedUntil: blockedUntil.toISOString(),
            },
            diagnostic: ['User blocked'],
        },
        {
            name: 'incomplete password data',
            logins: [{ ...passwordLogin, loginData: '{}' }],
            response: notFound,
            diagnostic: [
                'User password login data corrupted',
                passwordLogin.id,
            ],
        },
        {
            name: 'wrong password',
            logins: [passwordLogin],
            response: {
                error: 'User login failed attempt',
                errorCode: 'login_failed',
                leftAttempts: 3,
            },
            diagnostic: ['User password not matching'],
        },
    ];

    let userLogins: (typeof cases)[number]['logins'];
    const findLoginOwner = t.mock.fn(async () => null);
    const incrementFailedAttempts = t.mock.fn(async () => undefined);
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getUserWithLogins: async (userName: string) => {
                assert.equal(userName, email);
                return userLogins ? { usersLogins: userLogins } : undefined;
            },
            getUserWithLoginsByLogin: findLoginOwner,
            incLoginFailedAttempts: incrementFailedAttempts,
        },
    });
    const { POST } = await import('../../app/api/auth/login/route');
    const consoleMethods = [
        'debug',
        'error',
        'info',
        'log',
        'warn',
    ] satisfies (keyof Console)[];

    for (const loginCase of cases) {
        await t.test(loginCase.name, async (subtest) => {
            userLogins = loginCase.logins;
            const logCalls: unknown[][] = [];
            for (const method of consoleMethods) {
                subtest.mock.method(console, method, (...args: unknown[]) => {
                    logCalls.push(args);
                });
            }

            const response = await POST(
                new Request('http://localhost/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: ` ${email.toUpperCase()} `,
                        password: 'synthetic-password',
                    }),
                }),
            );

            assert.equal(response.status, 404);
            assert.deepEqual(await response.json(), loginCase.response);
            assert.deepEqual(logCalls, [loginCase.diagnostic]);
        });
    }

    assert.deepEqual(
        findLoginOwner.mock.calls.map((call) => call.arguments),
        [['password', email]],
    );
    assert.deepEqual(
        incrementFailedAttempts.mock.calls.map((call) => call.arguments),
        [[passwordLogin.id]],
    );
});
