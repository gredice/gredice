import assert from 'node:assert/strict';
import test, { mock, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { ListCommandOptions } from '@vercel/blob';
import { NextRequest } from 'next/server';
import config from '../../vercel.json' with { type: 'json' };

test('one daily orphan scan shares the outbox maintenance window', () => {
    for (const name of [
        'garden-preview-blobs',
        'garden-preview-blob-deletions',
    ]) {
        const path = `/api/internal/cron/${name}`;
        assert.deepEqual(
            Object.entries(config.schedules).filter(
                ([, job]) => job.path === path,
            ),
            [
                [
                    name,
                    {
                        path,
                        schedule: '0 3 * * *',
                        requestMethod: 'GET',
                        jitter: 1,
                    },
                ],
            ],
        );
    }
    assert.ok(!('crons' in config));
});

const scheduledAt = '2026-12-17T03:00:00.000Z';
const now = Date.parse(scheduledAt) + 52_000;
const cutoff = now - 24 * 60 * 60 * 1000;

const claim = mock.fn(
    async ({
        notUpdatedSince,
    }: {
        notUpdatedSince: Date;
    }): Promise<{ cursor: string } | null> => {
        assert.equal(notUpdatedSince.toISOString(), scheduledAt);
        return { cursor: 'saved' };
    },
);
const exclusions = mock.fn(async () => ({
    referencedPathnames: new Set(['garden-previews/live']),
    queuedPathnames: new Set(['garden-previews/queued']),
}));
const save = mock.fn(async (_cursor: string | null) => {});
mock.module('@gredice/storage', {
    exports: {
        claimGardenPreviewBlobScan: claim,
        getGardenPreviewBlobScanExclusions: exclusions,
        setGardenPreviewBlobScanCursor: save,
    },
});

function preview(name: string) {
    return {
        pathname: `garden-previews/${name}`,
        uploadedAt: new Date(name === 'recent' ? cutoff + 1 : cutoff),
        url: `https://blob.test/${name}`,
    };
}

const list = mock.fn(async (_options: ListCommandOptions) => ({
    blobs: ['live', 'queued', 'recent', 'orphan'].map(preview),
    hasMore: false,
}));
const del = mock.fn(
    async (_urls: string[], _options: { abortSignal: AbortSignal }) => {},
);
mock.module('@vercel/blob', { exports: { list, del } });
const { GET } = await import(
    '../../app/api/internal/cron/garden-preview-blobs/route'
);

function setup(t: TestContext) {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
    const env = process.env;
    process.env = { ...env, CRON_SECRET: 'test-secret' };
    t.after(() => {
        process.env = env;
    });
    for (const fn of [claim, exclusions, save, list, del]) fn.mock.resetCalls();
}

function run(authorization = 'Bearer test-secret') {
    return GET(
        new NextRequest(
            'https://api.test/api/internal/cron/garden-preview-blobs',
            {
                headers: {
                    authorization,
                    'ce-vssscheduledat': scheduledAt,
                },
            },
        ),
    );
}

test('the authorized scan skips duplicate deliveries and leaves outbox paths to their worker', async (t) => {
    setup(t);
    assert.equal((await run('Bearer wrong')).status, 401);
    assert.equal(claim.mock.callCount(), 0);
    const response = await run();
    assert.equal(response.status, 200);
    assert.equal((await response.json()).referenced, 1);
    claim.mock.mockImplementationOnce(async () => null);
    assert.deepEqual(await (await run()).json(), {
        success: true,
        skipped: true,
    });
    assert.equal(exclusions.mock.callCount(), 1);
    assert.equal(list.mock.callCount(), 1);
    const { abortSignal, ...options } = list.mock.calls[0].arguments[0];
    assert.deepEqual(options, {
        prefix: 'garden-previews/',
        cursor: 'saved',
        limit: 500,
    });
    assert.equal(abortSignal?.aborted, false);
    assert.deepEqual(
        save.mock.calls.map((call) => call.arguments),
        [[null]],
    );
    assert.equal(del.mock.callCount(), 1);
    const [urls, deleteOptions] = del.mock.calls[0].arguments;
    assert.deepEqual(urls, ['https://blob.test/orphan']);
    assert.equal(deleteOptions.abortSignal.aborted, false);
});

test('a stalled list preserves the last saved cursor and stops before deletion', async (t) => {
    setup(t);
    const warn = t.mock.method(console, 'warn', () => {});
    list.mock.mockImplementationOnce(async () => {
        t.mock.timers.tick(39_000);
        return { blobs: [preview('orphan')], hasMore: true, cursor: 'next' };
    });
    const stalled = Promise.withResolvers<never>();
    list.mock.mockImplementationOnce(async () => stalled.promise, 1);

    const pending = run();
    await setImmediate();
    const { cursor, abortSignal } = list.mock.calls[1].arguments[0];
    assert.equal(cursor, 'next');
    t.mock.timers.tick(999);
    assert.equal(abortSignal?.aborted, false);
    t.mock.timers.tick(1);
    assert.equal(abortSignal?.aborted, true);
    const response = await pending;
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.stoppedForTimeBudget, true);
    assert.equal(body.durationMs, 40_000);
    assert.equal(body.hasMore, true);
    assert.equal(body.scanned, 1);
    assert.equal(body.orphaned, 1);
    assert.equal(body.deleted, 0);
    assert.equal(warn.mock.calls[0].arguments[1].operation, 'list');
    stalled.reject(new Error('late list failure'));
    await setImmediate();
    assert.deepEqual(
        save.mock.calls.map((call) => call.arguments),
        [['next']],
    );
    assert.equal(del.mock.callCount(), 0);
});

test('a stalled delete batch uses only the remaining time and counts confirmed deletes', async (t) => {
    setup(t);
    const warn = t.mock.method(console, 'warn', () => {});
    list.mock.mockImplementationOnce(async () => ({
        blobs: Array.from({ length: 201 }, (_, i) => preview(String(i))),
        hasMore: false,
    }));
    del.mock.mockImplementationOnce(async () => {
        t.mock.timers.tick(39_500);
    });
    const stalled = Promise.withResolvers<void>();
    del.mock.mockImplementationOnce(async () => stalled.promise, 1);

    const pending = run();
    await setImmediate();
    const [batch, { abortSignal }] = del.mock.calls[1].arguments;
    assert.equal(batch.length, 100);
    t.mock.timers.tick(499);
    assert.equal(abortSignal.aborted, false);
    t.mock.timers.tick(1);
    assert.equal(abortSignal.aborted, true);
    const response = await pending;
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.stoppedForTimeBudget, true);
    assert.equal(body.durationMs, 40_000);
    assert.equal(body.orphaned, 201);
    assert.equal(body.deleted, 100);
    assert.equal(body.failed, 0);
    assert.equal(warn.mock.calls[0].arguments[1].operation, 'delete');
    stalled.resolve();
    await setImmediate();
    assert.equal(del.mock.callCount(), 2);
});

test('a listing error still resets an invalid saved cursor', async (t) => {
    setup(t);
    const errors = t.mock.method(console, 'error', () => {});
    list.mock.mockImplementationOnce(async () => {
        throw new Error('invalid cursor https://blob.test/secret');
    });
    await assert.rejects(run(), {
        message: 'Garden preview Blob listing failed',
    });
    assert.doesNotMatch(
        JSON.stringify(errors.mock.calls[0].arguments),
        /saved|secret/,
    );
    assert.deepEqual(
        save.mock.calls.map((call) => call.arguments),
        [[null]],
    );
    assert.equal(del.mock.callCount(), 0);
});

test('time spent claiming the scan counts against the first list deadline', async (t) => {
    setup(t);
    t.mock.method(console, 'warn', () => {});
    claim.mock.mockImplementationOnce(async () => {
        t.mock.timers.tick(40_000);
        return { cursor: 'saved' };
    });
    const body = await (await run()).json();
    assert.equal(body.stoppedForTimeBudget, true);
    assert.equal(body.scanned, 0);
    assert.equal(body.startedFromSavedCursor, true);
    assert.equal(list.mock.callCount(), 0);
    assert.equal(save.mock.callCount(), 0);
    assert.equal(del.mock.callCount(), 0);
});
