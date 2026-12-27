import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
    expiredMacOSDynamicWallpaperBlobPathnames,
    handleWallpaperBlobCleanupCron,
} from './macOSDynamicWallpaperBlobCleanup';

const now = Date.parse('2026-12-24T04:17:37Z');
const prefix = 'wallpapers/macos-dynamic/';
const cutoff = new Date(now - 2 * 60 * 60 * 1_000);

function expiredBlobs(count: number) {
    return Array.from({ length: count }, (_, index) => ({
        pathname: `${prefix}input/${index}.bin`,
        uploadedAt: cutoff,
    }));
}

function setup(t: TestContext) {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
    const previous = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'test-secret';
    t.after(() => {
        if (previous === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = previous;
    });
}

function request(authorization = 'Bearer test-secret') {
    return new Request(
        'https://api.gredice.com/api/internal/cron/wallpaper-blobs',
        { headers: { authorization } },
    );
}

test('wallpaper Blob cleanup selects only expired temporary files', () => {
    assert.deepEqual(
        expiredMacOSDynamicWallpaperBlobPathnames({
            blobs: [
                {
                    pathname: 'wallpapers/macos-dynamic/input/old.png',
                    uploadedAt: new Date(cutoff.getTime() - 1),
                },
                {
                    pathname: 'wallpapers/macos-dynamic/output/current.heic',
                    uploadedAt: new Date(cutoff.getTime() + 1),
                },
                {
                    pathname: 'wallpapers/macos-dynamic-other/old.png',
                    uploadedAt: cutoff,
                },
            ],
            cutoff,
        }),
        ['wallpapers/macos-dynamic/input/old.png'],
    );
});

test('wallpaper cleanup rejects invalid auth before accessing Blob', async (t) => {
    setup(t);
    const response = await handleWallpaperBlobCleanupCron(
        request('Bearer wrong'),
        {
            list: async () => assert.fail('Unexpected list'),
            del: async () => assert.fail('Unexpected delete'),
        },
    );
    assert.equal(response.status, 401);
});

test('wallpaper cleanup lists only the wallpaper prefix and fixes the two-hour cutoff at start', async (t) => {
    setup(t);
    const expired = `${prefix}output/old.bin`;
    const deleted: string[] = [];
    const response = await handleWallpaperBlobCleanupCron(request(), {
        list: async (options) => {
            assert.equal(options.prefix, prefix);
            assert.equal(options.limit, 500);
            t.mock.timers.tick(1_000);
            return {
                blobs: [
                    { pathname: expired, uploadedAt: cutoff },
                    { pathname: 'garden-previews/old.png', uploadedAt: cutoff },
                    {
                        pathname: `${prefix}input/fresh.bin`,
                        uploadedAt: new Date(cutoff.getTime() + 1),
                    },
                ],
                hasMore: false,
            };
        },
        del: async (paths) => {
            assert.ok(Array.isArray(paths));
            deleted.push(...paths);
        },
    });
    assert.deepEqual(deleted, [expired]);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.scanned, 3);
    assert.equal(body.expired, 1);
    assert.equal(body.deleted, 1);
    assert.equal(body.stoppedForTimeBudget, false);
});

for (const operation of ['list', 'delete']) {
    test(`wallpaper cleanup bounds a stalled ${operation} by the remaining budget`, async (t) => {
        setup(t);
        const warn = t.mock.method(console, 'warn', () => {});
        const listing = operation === 'list';
        const started = Promise.withResolvers<AbortSignal | undefined>();
        const stalled = Promise.withResolvers<never>();
        let pages = 0;
        let batches = 0;

        const pending = handleWallpaperBlobCleanupCron(request(), {
            list: async ({ cursor, abortSignal }) => {
                pages++;
                if (pages === 1) {
                    t.mock.timers.tick(39_000);
                    return {
                        blobs: expiredBlobs(201),
                        hasMore: listing,
                        cursor: 'next',
                    };
                }
                assert.equal(cursor, 'next');
                started.resolve(abortSignal);
                return stalled.promise;
            },
            del: async (batch, options) => {
                batches++;
                assert.equal(batch.length, 100);
                if (batches === 1) return;
                started.resolve(options?.abortSignal);
                return stalled.promise;
            },
        });

        const signal = await started.promise;
        t.mock.timers.tick(999);
        assert.equal(signal?.aborted, false);
        t.mock.timers.tick(1);
        assert.equal(signal?.aborted, true);

        // The operation ignores cancellation and stays pending until after the response.
        const response = await pending;
        const body = await response.json();
        assert.equal(response.status, 200);
        assert.equal(body.stoppedForTimeBudget, true);
        assert.equal(body.durationMs, 40_000);
        assert.equal(body.scanned, 201);
        assert.equal(body.expired, 201);
        assert.equal(body.deleted, listing ? 0 : 100);
        assert.equal(body.failed, 0);
        assert.equal(body.hasMore, listing);
        assert.equal(warn.mock.calls[0].arguments[1].operation, operation);
        stalled.reject(new Error('Late Blob failure'));
        assert.equal(pages, listing ? 2 : 1);
        assert.equal(batches, listing ? 0 : 2);
    });
}

test('a failed delete batch is counted and does not prevent later batches', async (t) => {
    setup(t);
    t.mock.method(console, 'error', () => {});
    let batches = 0;
    const response = await handleWallpaperBlobCleanupCron(request(), {
        list: async () => ({ blobs: expiredBlobs(101), hasMore: false }),
        del: async () => {
            if (++batches === 1) throw new Error('Blob unavailable');
        },
    });
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.success, false);
    assert.equal(body.stoppedForTimeBudget, false);
    assert.equal(body.failed, 100);
    assert.equal(body.deleted, 1);
});
