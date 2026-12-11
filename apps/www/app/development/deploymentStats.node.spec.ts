import assert from 'node:assert/strict';
import test from 'node:test';

test('shares successful aggregate reads until the time boundary, omits provider metadata and retries provider failures', async (t) => {
    const cached = new Map<string, unknown>();
    t.mock.module('next/cache', {
        namedExports: {
            unstable_cache:
                (read: () => Promise<unknown>, parts: string[]) => async () => {
                    const key = JSON.stringify(parts);
                    if (!cached.has(key)) cached.set(key, await read());
                    return cached.get(key);
                },
        },
    });
    const original = process.env.GREDICE_VERCEL_TOKEN;
    t.after(() => {
        if (original === undefined) delete process.env.GREDICE_VERCEL_TOKEN;
        else process.env.GREDICE_VERCEL_TOKEN = original;
    });
    process.env.GREDICE_VERCEL_TOKEN = 'local-test-token';
    const { getDeploymentStats, deploymentStatsCacheWindow } = await import(
        './deploymentStats'
    );
    const start = Date.parse('2026-03-29T21:59:58Z'); // 23:59 Zagreb after the DST change
    t.mock.timers.enable({ apis: ['Date'], now: start });
    let failing = false;
    let reads = 0;
    t.mock.method(console, 'error', () => undefined);
    t.mock.method(
        globalThis,
        'fetch',
        async (input: URL, init?: RequestInit) => {
            reads++;
            assert.equal(init?.cache, 'no-store');
            if (failing) return new Response(null, { status: 503 });
            return Response.json({
                deployments: [
                    {
                        uid: `dpl-${input.searchParams.get('projectId')}`,
                        created: start - 5_000,
                        target: 'production',
                        state: 'READY',
                        privateMetadata: 'sensitive-provider-data',
                    },
                ],
                pagination: { next: null },
            });
        },
    );
    const first = await getDeploymentStats();
    assert.equal(first.status, 'ready');
    assert.equal(reads, 8);
    assert.doesNotMatch(
        JSON.stringify([...cached.entries()]),
        /sensitive-provider-data|local-test-token/,
    );
    t.mock.timers.setTime(start + 1_000);
    assert.deepEqual(await getDeploymentStats(), first);
    assert.equal(reads, 8);
    assert.equal(
        deploymentStatsCacheWindow({ mode: 'rolling-30-days' }, start)
            .expiresAt,
        start + 2_000,
    );
    t.mock.timers.setTime(start + 3_000);
    failing = true;
    assert.equal((await getDeploymentStats()).status, 'unavailable');
    failing = false;
    const recovered = await getDeploymentStats();
    assert.equal(recovered.status, 'ready');
    assert.equal(reads, 24);
    assert.equal(
        deploymentStatsCacheWindow(
            { mode: 'last-month' },
            Date.parse('2026-12-31T22:59:58Z'),
        ).expiresAt,
        Date.parse('2026-12-31T23:00:00Z'),
    );
});
