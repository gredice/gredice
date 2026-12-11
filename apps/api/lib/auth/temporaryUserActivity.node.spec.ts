import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';

test('guest activity skips fresh sessions, coalesces due writes, and retries failed persistence', async (t) => {
    const now = new Date('2026-12-11T09:00:00Z');
    t.mock.timers.enable({ apis: ['Date'], now });
    t.mock.method(console, 'warn', () => {});
    let redisAvailable = true;
    let failWrite = false;
    const claims = new Map<string, string>();
    const set = t.mock.fn(async (key: string, token: string) => {
        if (!redisAvailable) throw new Error('Redis unavailable');
        if (claims.has(key)) return null;
        claims.set(key, token);
        return 'OK';
    });
    const evalCommand = t.mock.fn(
        async (
            _script: string,
            [key]: [string],
            [token, seconds]: [string, number],
        ) => {
            if (claims.get(key) !== token) return 0;
            if (seconds === 0) claims.delete(key);
            return 1;
        },
    );
    const touch = t.mock.fn(
        async (_userId: string, _options: { force?: boolean }) => {
            if (failWrite) throw new Error('Postgres unavailable');
            return true;
        },
    );
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            redisCacheKeyForEnvironment: (key: string) => key,
            redisFailFastClient: () => ({ set, eval: evalCommand }),
            touchTemporaryUserActivity: touch,
        },
    });
    const { touchTemporaryUserActivityBestEffort: recordActivity } =
        await import('./temporaryUserActivity');
    const due = { lastActiveAt: new Date('2026-12-11T07:59:59Z') };

    await recordActivity('fresh', { lastActiveAt: now });
    await recordActivity('retired', { lastActiveAt: new Date(0) });
    assert.equal(set.mock.callCount(), 0);
    assert.equal(touch.mock.callCount(), 0);

    await Promise.all([
        recordActivity('guest', due),
        recordActivity('guest', due),
    ]);
    assert.equal(touch.mock.callCount(), 1);
    assert.equal(evalCommand.mock.calls[0]?.arguments[2][1], 3600);

    await recordActivity('guest', { lastActiveAt: now, force: true });
    assert.equal(touch.mock.callCount(), 2);
    assert.deepEqual(touch.mock.calls[1]?.arguments, [
        'guest',
        { force: true },
    ]);

    failWrite = true;
    await recordActivity('retry', due);
    assert.equal(evalCommand.mock.calls[1]?.arguments[2][1], 0);
    failWrite = false;
    await recordActivity('retry', due);
    assert.equal(touch.mock.callCount(), 4);

    redisAvailable = false;
    await recordActivity('fallback', due);
    assert.equal(touch.mock.calls[4]?.arguments[0], 'fallback');
});
