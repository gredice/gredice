import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { AzureNamedKeyCredential, TableClient } from '@azure/data-tables';
import { activityDelivery } from '../lib/live/activityDelivery';
import { readAzureDomain } from '../lib/live/azureDomainActivity';
import {
    pruneAzureSystem,
    readAzureSystem,
    storeAzureBatch,
} from '../lib/live/azureSystemActivity';
import { HOUR_MS } from '../lib/live/recentSystemActivity';

const docker = (...args: string[]) =>
    execFileSync('docker', args, { encoding: 'utf8' }).trim();

function container(t: TestContext, ...args: string[]) {
    const id = docker('run', '--rm', '--detach', ...args);
    t.after(() => docker('rm', '--force', id));
    return id;
}

async function ready(start: () => Promise<unknown>) {
    for (let i = 0; ; i++) {
        try {
            await start();
            return;
        } catch (error) {
            if (i === 60) throw error;
            await setTimeout(100);
        }
    }
}

async function emulator(t: TestContext) {
    const secret = randomBytes(32).toString('base64');
    const azure = container(
        t,
        '--publish',
        '127.0.0.1::10002',
        '--env',
        `AZURITE_ACCOUNTS=statusfixture:${secret}`,
        'mcr.microsoft.com/azure-storage/azurite:3.38.0',
        'azurite-table',
        '--silent',
        '--tableHost',
        '0.0.0.0',
    );
    const url = `http://${docker('port', azure, '10002/tcp')}/statusfixture`;
    const table = (name: string) =>
        new TableClient(
            url,
            name,
            new AzureNamedKeyCredential('statusfixture', secret),
            { allowInsecureConnection: true, retryOptions: { maxRetries: 0 } },
        );
    const system = table('LiveSystemActivity');
    const domain = table('LiveDomainActivity');
    await ready(() => system.createTable());
    await domain.createTable();
    return { system, domain };
}

test('Azurite commits marker sets and saturating hours atomically, including overlap and replay', async (t) => {
    const { system, domain } = await emulator(t);
    const now = Date.parse('2026-12-15T11:35:00Z');
    const delivery = (id: string, eventCount = 1, time = now) =>
        activityDelivery(
            'vercel',
            id,
            [
                {
                    source: 'vercel',
                    type: 'vercel.function',
                    occurredAt: new Date(time),
                    eventCount,
                },
            ],
            new Date(now),
        );
    const a = delivery('a', 2);
    const b = delivery('b', 3);
    const c = delivery('c', 5);
    const results = await Promise.all([
        storeAzureBatch(system, [a, b], now),
        storeAzureBatch(system, [b, c], now),
    ]);
    assert.equal(results[0].deliveries + results[1].deliveries, 3);
    const count = async () =>
        (await readAzureSystem(system, now))[0]?.eventCount;
    assert.equal(await count(), 10);
    await Promise.all(
        ['d', 'e', 'f'].map((id) =>
            storeAzureBatch(system, [delivery(id)], now),
        ),
    );
    assert.equal(await count(), 13);
    const full = Array.from({ length: 50 }, (_, i) => delivery(`batch-${i}`));
    assert.deepEqual(await storeAzureBatch(system, full, now), {
        deliveries: 50,
        buckets: 1,
    });
    assert.equal(await count(), 63);
    assert.deepEqual(await storeAzureBatch(system, full, now), {
        deliveries: 0,
        buckets: 0,
    });
    assert.equal(await count(), 63);
    const afterCommit = system.submitTransaction.bind(system);
    const mock = t.mock.method(
        system,
        'submitTransaction',
        async (...args: Parameters<typeof afterCommit>) => {
            await afterCommit(...args);
            throw new Error('lost commit response');
        },
    );
    const retry = delivery('retry', 10);
    await assert.rejects(storeAzureBatch(system, [retry], now), /lost commit/);
    mock.mock.restore();
    assert.equal(
        (await storeAzureBatch(system, [retry, retry], now)).deliveries,
        0,
    );
    assert.equal(await count(), 73);
    await storeAzureBatch(
        system,
        [
            delivery('max', 2147483647),
            delivery('future', 1, now + 60000),
            delivery('expired', 1, now - 25 * HOUR_MS),
        ],
        now,
    );
    assert.equal(await count(), 2147483647);
    assert.equal((await readAzureSystem(system, now + HOUR_MS)).length, 1);
    assert.deepEqual(await readAzureSystem(system, now + 3 * HOUR_MS + 1), []);
    assert.equal((await pruneAzureSystem(system, now + 25 * HOUR_MS)).hours, 1);
    assert.deepEqual(await readAzureSystem(system, now), []);
    assert.equal(
        (await storeAzureBatch(system, [a], now + 6 * 24 * HOUR_MS)).deliveries,
        0,
    );
    assert.equal(
        (await pruneAzureSystem(system, now + 7 * 24 * HOUR_MS)).deliveries,
        0,
    );
    assert.equal(
        (await pruneAzureSystem(system, now + 7 * 24 * HOUR_MS + 1)).deliveries,
        60,
    );
    assert.equal(
        (await storeAzureBatch(system, [a], now + 8 * 24 * HOUR_MS)).deliveries,
        1,
    );

    const historyHour = Math.floor(now / HOUR_MS);
    await system.submitTransaction(
        Array.from({ length: 49 }, (_, i) => [
            'create',
            {
                partitionKey: 'system',
                rowKey: `h${String(historyHour - 25 - i).padStart(10, '0')}`,
                counts: '{}',
            },
        ]),
    );
    assert.deepEqual(await pruneAzureSystem(system, now + 8 * 24 * HOUR_MS), {
        hours: 48,
        deliveries: 0,
        bounded: true,
    });
    assert.deepEqual(await pruneAzureSystem(system, now + 8 * 24 * HOUR_MS), {
        hours: 1,
        deliveries: 0,
        bounded: false,
    });

    const { publishDomain, parsePublication } = await import(
        '../lib/live/azureDomainActivity'
    );
    const { domainPulse, domainLiveEventTypeEntries } = await import(
        '@gredice/js/liveActivity'
    );
    const types = [
        ...new Map(
            domainLiveEventTypeEntries.map((e) => [e.category, e.type]),
        ).values(),
    ];
    assert.equal(types.length, 5);
    const events = types.flatMap((type) =>
        Array.from({ length: 96 }, (_, i) =>
            domainPulse({
                type,
                id: `private-${type}-${i}`,
                occurredAt: new Date(now),
                source: 'gredice',
                eventCount: 1,
            }),
        ),
    );
    const fullProjection = parsePublication(
        JSON.stringify({ version: '1', cutoff: now, events }),
        now,
    );
    assert.equal(await publishDomain(domain, fullProjection), true);
    assert.equal((await readAzureDomain(domain, now)).length, 480);
    for await (const row of domain.listEntities())
        assert.doesNotMatch(JSON.stringify(row), /private/);
});

test('signed routes preserve Redis deliveries through Azure outages, lost ACKs and replay', async (t) => {
    const previous = { ...process.env };
    const redisId = container(t, 'redis:7-alpine');
    t.after(() => {
        process.env = previous;
    });
    const tables = await emulator(t);
    Object.assign(process.env, {
        GREDICE_LIVE_BUFFER_REST_API_URL: 'https://buffer.invalid',
        GREDICE_LIVE_BUFFER_REST_API_TOKEN: 'fixture',
        GREDICE_LIVE_BUFFER_PREFIX: 'fixture',
        VERCEL_ENV: 'test',
        STATUS_AZURE_TENANT_ID: 'fixture',
        STATUS_LIVE_AZURE_WRITER_ID: 'fixture',
        GREDICE_LIVE_GITHUB_WEBHOOK_SECRET: 'fixture',
        GREDICE_LIVE_VERCEL_DRAIN_SECRET: 'fixture',
        CRON_SECRET: 'fixture',
    });
    t.mock.module('next/cache', {
        namedExports: { unstable_cache: (query: unknown) => query },
    });
    const roles: string[] = [];
    t.mock.module('../lib/live/liveTables.ts', {
        namedExports: {
            ...(await import('../lib/live/liveTables')),
            liveTables: (role: string) => {
                roles.push(role);
                return tables;
            },
        },
    });
    let loseAck = false;
    let redisOffline = false;
    const redis = (...args: string[]) =>
        JSON.parse(docker('exec', redisId, 'redis-cli', '--json', ...args));
    t.mock.method(
        globalThis,
        'fetch',
        async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
            assert.equal(String(input), 'https://buffer.invalid/');
            if (redisOffline) throw new Error('offline');
            assert.doesNotMatch(String(init?.body), /private|987654321/);
            const command = JSON.parse(String(init?.body));
            if (loseAck && command[1].includes('ZREM'))
                throw new Error('lost ACK');
            return Response.json({ result: redis(...command.map(String)) });
        },
    );
    t.mock.method(console, 'error', () => undefined);
    t.mock.method(console, 'warn', () => undefined);
    const { POST } = await import('../app/api/live/ingest/[source]/route');
    const { GET: flush } = await import('../app/api/live/flush/route');
    const { GET: pressure } = await import('../app/api/live/pressure/route');
    const { GET: retention } = await import('../app/api/live/retention/route');
    const { GET: feed } = await import('../app/api/live/route');
    const cron = new Request('http://localhost/cron', {
        headers: { authorization: 'Bearer fixture' },
    });
    const github = (id: string) => {
        const body = '{"repository":"private"}';
        return POST(
            new Request('http://localhost/', {
                method: 'POST',
                body,
                headers: {
                    'x-github-delivery': id,
                    'x-github-event': 'push',
                    'x-hub-signature-256': `sha256=${createHmac('sha256', 'fixture').update(body).digest('hex')}`,
                },
            }),
            { params: Promise.resolve({ source: 'github' }) },
        );
    };
    const body = JSON.stringify([
        { source: 'lambda', timestamp: Date.now(), message: 'private' },
    ]);
    const signature = createHmac('sha1', 'fixture').update(body).digest('hex');
    const vercel = (prefix = '') =>
        POST(
            new Request('http://localhost/', {
                method: 'POST',
                body,
                headers: {
                    'x-vercel-signature': prefix + signature,
                },
            }),
            { params: Promise.resolve({ source: 'vercel' }) },
        );
    assert.equal((await github('private-first')).status, 202);
    assert.equal((await vercel('sha1=')).status, 202);
    // A previous deployment checks only the literal header hash on retry.
    // It must see the pending record even when the new handler ran first.
    const previousId = activityDelivery('vercel', `sha1=${signature}`, []).id;
    assert.equal(redis('HEXISTS', 'fixture:test:v1:pending', previousId), 1);
    assert.equal((await vercel()).status, 202);
    const pending = () => redis('HLEN', 'fixture:test:v1:pending');
    assert.equal(pending(), 2);
    const failure = t.mock.method(
        tables.system,
        'submitTransaction',
        async () => {
            throw new Error('outage');
        },
    );
    assert.equal((await flush(cron)).status, 503);
    failure.mock.restore();
    assert.equal(pending(), 2);
    assert.equal((await (await flush(cron)).json()).deliveries, 2);
    assert.equal(pending(), 0);
    assert.equal(redis('EXISTS', `fixture:test:v1:live-seen:${previousId}`), 1);
    assert.equal((await vercel()).status, 202);
    assert.equal(pending(), 0);
    const poll = async () => (await feed()).json();
    assert.equal((await github('private-first')).status, 202);
    assert.equal(pending(), 0);
    assert.equal((await github('private-next')).status, 202);
    assert.equal((await (await pressure(cron)).json()).status, 'deferred');
    const [oldest] = redis('ZRANGE', 'fixture:test:v1:order', '0', '0');
    redis(
        'ZADD',
        'fixture:test:v1:order',
        String(Date.now() - 66 * 60_000),
        oldest,
    );
    loseAck = true;
    assert.equal((await pressure(cron)).status, 503);
    assert.equal(pending(), 1);
    loseAck = false;
    assert.equal((await (await pressure(cron)).json()).duplicates, 1);
    assert.equal((await (await flush(cron)).json()).status, 'empty');
    assert.equal((await retention(cron)).status, 200);
    assert.equal(
        (await readAzureSystem(tables.system, Date.now())).reduce(
            (sum, event) => sum + event.eventCount,
            0,
        ),
        3,
    );
    assert.equal((await poll()).sourceTotals.gredice, 0);
    const { POST: receive } = await import('../app/api/live/domain/route');
    const { domainPulse, domainSignature } = await import(
        '@gredice/js/liveActivity'
    );
    const cutoff = Date.now();
    const events = [
        domainPulse({
            source: 'gredice',
            type: 'garden.create',
            id: '987654321',
            occurredAt: new Date(cutoff - 1000),
            eventCount: 1,
        }),
    ];
    process.env.VERCEL_ENV = 'production';
    process.env.STATUS_DOMAIN_SECRET = 'fixture';
    const send = (body: string) =>
        receive(
            new Request('https://status.gredice.com/api/live/domain', {
                method: 'POST',
                body,
                headers: {
                    host: 'status.gredice.com',
                    'content-length': String(body.length),
                    'x-status-domain': domainSignature('fixture', body),
                },
            }),
        );
    const payload = JSON.stringify({ version: '1', cutoff, events });
    assert.equal(await (await send(payload)).text(), '1');
    assert.equal(await (await send(payload)).text(), '1');
    assert.equal(
        (await send(JSON.stringify({ version: '1', cutoff, events: [] })))
            .status,
        409,
    );
    for (let i = 0; i < 5; i++) {
        const snapshot = await poll();
        assert.equal(snapshot.source, 'combined-events');
        assert.equal(snapshot.sourceTotals.gredice, 1);
        assert.equal(snapshot.sourceTotals.vercel, 1);
        assert.ok(snapshot.sourceTotals.github >= 1);
        assert.doesNotMatch(
            JSON.stringify(snapshot),
            /987654321|private|fixture/,
        );
        assert.equal(roles.at(-1), 'reader');
    }
    redisOffline = true;
    const durable = await poll();
    assert.equal(durable.source, 'combined-events');
    assert.equal(durable.sourceTotals.gredice, 1);
    assert.equal(durable.sourceTotals.vercel, 1);
    assert.ok(durable.sourceTotals.github >= 1);
    const failed = t.mock.method(tables.domain, 'getEntity', () => {
        throw new Error('private');
    });
    assert.equal((await poll()).sourceTotals.gredice, 0);
    failed.mock.restore();
    assert.ok(roles.includes('checkpoint') && roles.includes('writer'));
    for await (const row of tables.domain.listEntities())
        assert.doesNotMatch(JSON.stringify(row), /987654321|private|fixture/);
});

test('versioned domain row survives lost ACKs, concurrent writers and idle expiration', async (t) => {
    const { domain } = await emulator(t);
    const { publishDomain, readPublication, parsePublication } = await import(
        '../lib/live/azureDomainActivity'
    );
    const cutoff = Date.now();
    const events = [
        {
            id: 'abcdefgh1234',
            type: 'garden.create',
            occurredAt: new Date(cutoff).toISOString(),
            lane: 2,
            intensity: 1,
        },
    ];
    const initial = parsePublication(
        JSON.stringify({ version: '1', cutoff, events }),
        cutoff,
    );
    assert.equal(await publishDomain(domain, initial), true);
    assert.equal(await publishDomain(domain, initial), true);
    assert.equal(
        await publishDomain(domain, { ...initial, events: [] }),
        false,
    );
    assert.equal((await readAzureDomain(domain, cutoff)).length, 1);
    assert.deepEqual(
        await readAzureDomain(domain, cutoff + 3 * HOUR_MS + 1),
        [],
    );
    const newest = { ...initial, version: '10', events: [] };
    await Promise.allSettled([
        publishDomain(domain, { ...initial, version: '9' }),
        publishDomain(domain, newest),
    ]);
    assert.equal(await publishDomain(domain, newest), true);
    assert.equal(await publishDomain(domain, initial), false);
    assert.deepEqual(await readPublication(domain), newest);
});
