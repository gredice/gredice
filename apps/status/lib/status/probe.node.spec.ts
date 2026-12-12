import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../../app/api/status/probe/route';
import { defaultServices } from './defaultServices';
import { readObservations } from './getStatusPageData';
import {
    intervalMs,
    type Observation,
    observationTable,
    rowKey,
} from './observations';
import { probe, runProbes } from './probe';
import type { DefaultService } from './types';

const scheduled = Date.parse('2026-12-12T10:00:00Z');

function sample(service: DefaultService, time = scheduled): Observation {
    return {
        PartitionKey: service.id,
        RowKey: rowKey(time),
        scheduledAt: new Date(time).toISOString(),
        observedAt: new Date(time + 234).toISOString(),
        outcome: 'operational',
        latencyMs: 234,
    };
}

test('the six GETs follow redirects and expect 200 except for unauthenticated Admin', async () => {
    assert.equal(defaultServices.length, 6);
    for (const service of defaultServices) {
        const admin = service.id === 'app';
        if (admin) assert.equal(service.url, 'https://app.gredice.com/admin');
        let calls = 0;
        const row = await probe(service, scheduled, async (url, init) => {
            calls++;
            assert.equal(url, service.url);
            assert.equal(init?.method, 'GET');
            assert.equal(init?.redirect, 'follow');
            assert.equal(init?.credentials, 'omit');
            assert.ok(init?.signal);
            assert.equal(new Headers(init?.headers).get('authorization'), null);
            return new Response('private response', {
                status: admin ? 401 : 200,
            });
        });
        assert.equal(calls, 1);
        assert.equal(row.outcome, 'operational');
        assert.ok(!JSON.stringify(row).includes('private'));
    }
});

test('one retry for timeouts and unexpected statuses, including Admin returning 200', async () => {
    const admin = defaultServices.find((service) => service.id === 'app');
    assert.ok(admin);
    for (const status of [0, 200, 403, 503]) {
        let calls = 0;
        const row = await probe(admin, scheduled, async () => {
            calls++;
            if (!status)
                throw new DOMException('private failure', 'TimeoutError');
            return new Response('private body', { status });
        });
        assert.equal(calls, 2);
        assert.equal(row.outcome, 'down');
        assert.ok(!JSON.stringify(row).includes('private'));
    }
    let attempts = 0;
    assert.equal(
        (
            await probe(
                admin,
                scheduled,
                async () =>
                    new Response(null, {
                        status: ++attempts === 1 ? 500 : 401,
                    }),
            )
        ).outcome,
        'operational',
    );
    assert.equal(attempts, 2);
});

test('partial writes never advance the heartbeat and retries fill only missing rows', async () => {
    const rows = new Map<string, Observation>();
    let fail = true;
    const table = {
        async insert(row: Observation) {
            if (fail && row.PartitionKey === 'farm') throw new Error('storage');
            const key = row.PartitionKey + row.RowKey;
            if (rows.has(key)) return false;
            rows.set(key, row);
            return true;
        },
        async prune() {},
    };
    const check = async (service: DefaultService, time: number) =>
        sample(service, time);
    await assert.rejects(runProbes(table, scheduled, check), /Incomplete/);
    assert.equal(rows.size, 5);
    assert.ok(
        ![...rows.values()].some((row) => row.PartitionKey === 'heartbeat'),
    );
    fail = false;
    assert.equal((await runProbes(table, scheduled + 500, check)).inserted, 1);
    assert.equal((await runProbes(table, scheduled + 600, check)).inserted, 0);
    assert.equal(
        (await runProbes(table, scheduled + intervalMs, check)).inserted,
        6,
    );
    assert.equal(rows.size, 14);
});

test('recovery retains previous outage and exposes actual observation times', async () => {
    const [service] = defaultServices;
    const down: Observation = { ...sample(service), outcome: 'down' };
    const recovered = sample(service, scheduled + intervalMs);
    const outage = await readObservations(
        async (id) => (id === service.id ? [down] : []),
        scheduled + 500,
    );
    assert.equal(outage.overallStatus, 'down');
    const page = await readObservations(
        async (id) => (id === service.id ? [recovered, down] : []),
        scheduled + intervalMs + 500,
    );
    assert.equal(page.services[0].status, 'operational');
    assert.equal(page.updatedAt, recovered.observedAt);
    assert.deepEqual(
        page.services[0].history.map((item) => item.status),
        ['operational', 'down'],
    );
    assert.equal(page.overallStatus, 'unknown');
});

test('partial and complete storage failures cannot leak diagnostics or give a green summary', async () => {
    for (const all of [false, true]) {
        const page = await readObservations(async (id) => {
            if (all || id === 'app') throw new Error('private');
            return [sample(defaultServices[0])];
        }, scheduled + 500);
        assert.equal(page.services.length, 6);
        assert.equal(page.overallStatus, 'unknown');
        assert.equal(
            page.services.filter((item) => item.status === 'unknown').length,
            all ? 6 : 1,
        );
        assert.ok(page.sourceError);
        assert.ok(!JSON.stringify(page).includes('private'));
    }
});

test('bounded Table REST queries, insert conflicts and safe retention', async (t) => {
    const row = sample(defaultServices[0]);
    const expired = rowKey(scheduled - 31 * 86400000);
    const calls: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (input: string, init: RequestInit) => {
            const url = new URL(input);
            calls.push(init.method ?? '');
            assert.equal(
                new Headers(init.headers).get('Authorization'),
                'Bearer test',
            );
            assert.ok(init.signal);
            if (init.method === 'POST')
                return new Response(null, { status: 409 });
            if (init.method === 'DELETE') {
                assert.ok(url.pathname.includes(expired));
                return new Response(null, { status: 204 });
            }
            const pruning = url.searchParams.has('$select');
            assert.equal(url.searchParams.get('$top'), pruning ? '3' : '24');
            assert.match(
                url.searchParams.get('$filter') ?? '',
                pruning ? /RowKey gt/ : /RowKey le/,
            );
            return Response.json({
                value: pruning ? [{ RowKey: expired }] : [row],
            });
        },
    );
    const table = observationTable('test');
    assert.equal(await table.insert(row), false);
    assert.deepEqual(await table.history('www', scheduled), [row]);
    await table.prune('www', scheduled);
    assert.deepEqual(calls, ['POST', 'GET', 'GET', 'DELETE']);
});

test('bad rows and failed reads are unavailable, never classified as probe failures', async (t) => {
    const table = observationTable('test');
    t.mock.method(globalThis, 'fetch', async () =>
        Response.json({
            value: [{ ...sample(defaultServices[0]), outcome: 'invalid' }],
        }),
    );
    await assert.rejects(table.history('www', scheduled), /Invalid/);
    t.mock.restoreAll();
    t.mock.method(
        globalThis,
        'fetch',
        async () => new Response('private', { status: 503 }),
    );
    await assert.rejects(table.history('www', scheduled), /unavailable/);
});

test('the scheduled route denies untrusted invocations before contacting Azure or targets', async (t) => {
    const http = t.mock.method(globalThis, 'fetch', async () => {
        throw new Error('unexpected');
    });
    const response = await GET(
        new Request('https://status.gredice.com/api/status/probe'),
    );
    assert.equal(response.status, 401);
    assert.equal(http.mock.calls.length, 0);
});
