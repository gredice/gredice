import assert from 'node:assert/strict';
import test from 'node:test';
import { runDueWork } from './dueWork';
import { confirmSocialPosts } from './socialConfirmation';

test('a future confirmation hint skips Admin and a due one schedules the next lookup without running the publishing queue', async () => {
    process.env.SOCIAL_PUBLISHING_QUEUE_SECRET = 'test-only';
    process.env.GREDICE_ADMIN_APP_URL = 'https://admin.example.test';
    const now = new Date();
    const next = new Date(now.getTime() + 120000);
    const signal = {
        generation: 1,
        checkedAt: now.getTime(),
        dueAt: now.getTime() + 1000,
    };
    const calls: string[] = [];
    const deps = {
        now: () => now,
        read: async () => signal,
        nextDueAt: async () => {
            calls.push('projection');
            return next;
        },
        acknowledge: async (
            job: string,
            generation: number,
            due: Date | null,
        ) => {
            assert.equal(job, 'social-confirmation');
            assert.equal(generation, 1);
            assert.equal(due, next);
            calls.push('ack');
            return true;
        },
    };
    const run = () =>
        confirmSocialPosts(async (url, init) => {
            calls.push(String(url));
            assert.equal(init?.method, 'POST');
            assert.equal(init.redirect, 'error');
            assert.equal(
                new Headers(init.headers).get('authorization'),
                'Bearer test-only',
            );
            return Response.json({ success: true, pending: 1 });
        });
    await runDueWork(
        'social-confirmation',
        run,
        { recoveryPreflight: true },
        deps,
    );
    assert.deepEqual(calls, []);
    signal.dueAt = now.getTime();
    await runDueWork(
        'social-confirmation',
        run,
        { recoveryPreflight: true },
        deps,
    );
    assert.deepEqual(calls, [
        'https://admin.example.test/api/social-publishing/confirm',
        'projection',
        'ack',
    ]);
    calls.length = 0;
    const failure = await runDueWork(
        'social-confirmation',
        () => confirmSocialPosts(async () => Response.json({ success: false })),
        {},
        deps,
    );
    assert.equal(failure.status, 502);
    assert.deepEqual(calls, []);
    signal.checkedAt = 0;
    await runDueWork(
        'social-confirmation',
        run,
        { recoveryPreflight: true },
        deps,
    );
    assert.deepEqual(calls, ['projection', 'ack']);
});
