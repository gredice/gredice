import assert from 'node:assert/strict';
import test from 'node:test';

const example = {
    id: 21,
    entityId: 31,
    raisedBedId: 41,
    raisedBedFieldId: null,
    status: 'completed',
    createdAt: '2026-12-01T10:11:12.123Z',
    completedAt: '2026-12-02T10:11:12.456Z',
};

const secret = 'fixture-secret-for-local-test-only';

test('public garden summaries use a scoped worker and fall back to the canonical reader', async (t) => {
    const values = {
        TEST_ENV: '1',
        VERCEL_ENV: undefined,
        GREDICE_GARDEN_OPERATIONS_GO_ORIGIN: 'http://127.0.0.1:48980',
        GREDICE_GARDEN_OPERATIONS_GO_SECRET: secret,
    };
    for (const [key, value] of Object.entries(values)) {
        const previous = process.env[key];
        t.after(() => {
            if (previous === undefined) delete process.env[key];
            else process.env[key] = previous;
        });
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
    const fallback = t.mock.fn(async (accountId: string, gardenId: number) => {
        assert.equal(accountId, 'account-owner');
        assert.equal(gardenId, 72);
        return [];
    });
    t.mock.module('@gredice/storage', {
        exports: { getAppliedRaisedBedOperationSummariesForGarden: fallback },
    });

    const timeout = t.mock.method(
        AbortSignal,
        'timeout',
        (milliseconds: number) => {
            assert.equal(milliseconds, 200);
            return new AbortController().signal;
        },
    );

    let mode: 'success' | 'legacy' | 'malformed' | 'failure' = 'success';
    const fetch = t.mock.method(
        globalThis,
        'fetch',
        async (url: URL, init: RequestInit) => {
            assert.equal(
                url.href,
                'http://127.0.0.1:48980/api/internal/garden/operation-summaries',
            );
            assert.equal(init.redirect, 'error');
            assert.equal(init.method, 'POST');
            assert.equal(
                new Headers(init.headers).get('authorization'),
                `Bearer ${secret}`,
            );
            assert.equal(
                init.body,
                JSON.stringify({ accountId: 'account-owner', gardenId: 72 }),
            );
            if (mode === 'legacy') return new Response(null, { status: 409 });
            if (mode === 'failure') throw new TypeError('worker offline');
            return Response.json(
                mode === 'success'
                    ? [example]
                    : [{ ...example, createdAt: 'bad' }],
                {
                    headers: { 'x-gredice-garden-operations': 'scene-v1' },
                },
            );
        },
    );
    const read = (await import('./gardenOperationSummaries'))
        .readPublicGardenOperationSummaries;
    const native = await read('account-owner', 72);
    assert.deepEqual(native.items, [
        {
            ...example,
            createdAt: new Date(example.createdAt),
            scheduledDate: undefined,
            completedAt: new Date(example.completedAt),
        },
    ]);
    assert.match(native.serverTiming, /desc=Go$/);
    assert.equal(fallback.mock.callCount(), 0);

    const warning = t.mock.method(console, 'warn', () => {});
    for (const fallbackMode of ['legacy', 'malformed', 'failure'] as const) {
        mode = fallbackMode;
        const result = await read('account-owner', 72);
        assert.deepEqual(result.items, []);
        assert.match(result.serverTiming, /desc=TypeScript$/);
    }
    assert.equal(warning.mock.callCount(), 1);
    assert.equal(fallback.mock.callCount(), 3);

    process.env.GREDICE_GARDEN_OPERATIONS_GO_ORIGIN =
        'http://untrusted.example';
    await read('account-owner', 72);
    assert.equal(fetch.mock.callCount(), 4);
    assert.equal(timeout.mock.callCount(), 4);
    assert.equal(fallback.mock.callCount(), 4);
});
