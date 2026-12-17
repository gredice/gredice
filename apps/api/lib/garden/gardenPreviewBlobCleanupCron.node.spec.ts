import assert from 'node:assert/strict';
import test from 'node:test';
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

test('the authorized scan skips duplicate deliveries and leaves outbox paths to their worker', async (t) => {
    const scheduledAt = '2026-12-17T03:00:00.000Z';
    const now = Date.parse(scheduledAt) + 52_000;
    t.mock.timers.enable({ apis: ['Date'], now });
    const env = process.env;
    process.env = { ...env, CRON_SECRET: 'test-secret' };
    t.after(() => {
        process.env = env;
    });

    const claim = t.mock.fn(
        async ({
            notUpdatedSince,
        }: {
            notUpdatedSince: Date;
        }): Promise<{ cursor: string } | null> => {
            assert.equal(notUpdatedSince.toISOString(), scheduledAt);
            return { cursor: 'saved' };
        },
    );
    const exclusions = t.mock.fn(async () => ({
        referencedPathnames: new Set(['garden-previews/live']),
        queuedPathnames: new Set(['garden-previews/queued']),
    }));
    const save = t.mock.fn(async (_cursor: string | null) => {});
    t.mock.module('@gredice/storage', {
        exports: {
            claimGardenPreviewBlobScan: claim,
            getGardenPreviewBlobScanExclusions: exclusions,
            setGardenPreviewBlobScanCursor: save,
        },
    });
    const cutoff = now - 24 * 60 * 60 * 1000;
    const list = t.mock.fn(async (_options: unknown) => ({
        blobs: ['live', 'queued', 'recent', 'orphan'].map((name) => ({
            pathname: `garden-previews/${name}`,
            uploadedAt: new Date(name === 'recent' ? cutoff + 1 : cutoff),
            url: `https://blob.test/${name}`,
        })),
        hasMore: false,
    }));
    const del = t.mock.fn(async (_urls: string[]) => {});
    t.mock.module('@vercel/blob', { exports: { list, del } });
    const { GET } = await import(
        '../../app/api/internal/cron/garden-preview-blobs/route'
    );
    const run = (authorization = 'Bearer test-secret') =>
        GET(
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

    assert.equal((await run('Bearer wrong')).status, 401);
    assert.equal(claim.mock.callCount(), 0);
    const response = await run();
    assert.equal(response.status, 200);
    assert.equal((await response.json()).referenced, 1);
    claim.mock.mockImplementation(async () => null);
    assert.deepEqual(await (await run()).json(), {
        success: true,
        skipped: true,
    });
    assert.equal(exclusions.mock.callCount(), 1);
    assert.deepEqual(
        list.mock.calls.map((call) => call.arguments),
        [[{ prefix: 'garden-previews/', cursor: 'saved', limit: 500 }]],
    );
    assert.deepEqual(
        save.mock.calls.map((call) => call.arguments),
        [[null]],
    );
    assert.deepEqual(
        del.mock.calls.map((call) => call.arguments),
        [[['https://blob.test/orphan']]],
    );
});
