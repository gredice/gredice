import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';

test('hourly cleanup warms gardens, public content and profiles only after authorized, successful maintenance', async (t) => {
    const calls: string[] = [];
    let failCleanup = false;
    const cleanup = {
        checkedUsers: 4,
        deletedAccounts: 1,
        deletedUsers: 1,
        failedUserIds: [],
        cutoff: new Date('2026-12-01T00:00:00Z'),
    };
    t.mock.module('@gredice/storage', {
        exports: {
            cleanupDeliveryNativeAuth: async () => {
                calls.push('auth');
                return { deleted: 2 };
            },
            cleanupInactiveTemporaryAccounts: async () => {
                calls.push('accounts');
                if (failCleanup) throw new Error('cleanup failed');
                return cleanup;
            },
            warmPublicContentCache: async () => {
                calls.push('content');
                throw new Error('private database details');
            },
            warmPublicGardenCache: async () => {
                calls.push('gardens');
                throw new Error('private database details');
            },
        },
    });
    t.mock.module('../users/publicProfileWarmup', {
        exports: {
            warmPopularPublicProfiles: async () => {
                calls.push('profiles');
                throw new Error('private database details');
            },
        },
    });
    const warning = t.mock.method(console, 'warn', () => {});
    t.mock.method(console, 'error', () => {});
    const { GET } = await import(
        '../../app/api/internal/cron/temp-accounts/route'
    );
    const env = process.env;
    process.env = { ...env, CRON_SECRET: 'test-secret' };
    t.after(() => {
        process.env = env;
    });
    const run = (authorization: string) =>
        GET(
            new NextRequest(
                'https://api.example.test/api/internal/cron/temp-accounts',
                {
                    headers: { authorization },
                },
            ),
        );

    assert.equal((await run('Bearer wrong')).status, 401);
    assert.deepEqual(calls, []);
    const response = await run('Bearer test-secret');
    assert.equal(response.status, 200);
    const { timestamp, ...body } = await response.json();
    assert.ok(timestamp);
    assert.deepEqual(body, {
        success: true,
        nativeAuthCleanup: { deleted: 2 },
        ...cleanup,
        cutoff: cleanup.cutoff.toISOString(),
    });
    assert.deepEqual(calls, [
        'auth',
        'accounts',
        'gardens',
        'content',
        'profiles',
    ]);
    assert.equal(warning.mock.callCount(), 3);
    assert.doesNotMatch(
        JSON.stringify(warning.mock.calls.map((call) => call.arguments)),
        /private/,
    );

    calls.length = 0;
    failCleanup = true;
    assert.equal((await run('Bearer test-secret')).status, 500);
    assert.deepEqual(calls, ['auth', 'accounts']);
});
