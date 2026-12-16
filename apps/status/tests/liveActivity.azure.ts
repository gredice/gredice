import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { AzureNamedKeyCredential, TableClient } from '@azure/data-tables';
import pg from 'pg';
import { activityDelivery } from '../lib/live/activityDelivery';
import {
    checkpointDomain,
    readAzureDomain,
} from '../lib/live/azureDomainActivity';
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

    let queries = 0;
    const query = async () => {
        queries++;
        return Array.from({ length: 480 }, (_, index) => ({
            id: `private-${index}`,
            type: 'garden.create',
            source: 'gredice' as const,
            occurredAt: new Date(now),
            eventCount: 1,
        }));
    };
    await Promise.all([
        checkpointDomain(domain, query, now),
        checkpointDomain(domain, query, now),
    ]);
    assert.equal(queries, 1);
    const events = await readAzureDomain(domain, now);
    assert.equal(events.length, 480);
    assert.doesNotMatch(JSON.stringify(events), /private/);
    for await (const row of domain.listEntities())
        assert.doesNotMatch(JSON.stringify(row), /private/);
    const next = now + HOUR_MS;
    await assert.rejects(
        checkpointDomain(
            domain,
            async () => {
                throw new Error('interrupted');
            },
            next,
        ),
    );
    assert.deepEqual(await readAzureDomain(domain, next), events);
    assert.equal(
        (await checkpointDomain(domain, query, next + 1)).status,
        'busy',
    );
    assert.equal(
        (await checkpointDomain(domain, async () => [], next + 91000)).status,
        'published',
    );
    assert.deepEqual(await readAzureDomain(domain, next + 91000), []);
    assert.equal(
        (await checkpointDomain(domain, query, next + 92000)).status,
        'complete',
    );
    assert.equal(queries, 1);
    assert.equal(
        (await checkpointDomain(domain, async () => [], now + 5 * HOUR_MS))
            .expired,
        2,
    );
});

test('signed routes migrate pending Redis deliveries and isolate the single domain SQL query', async (t) => {
    const previous = { ...process.env };
    const redisId = container(t, 'redis:7-alpine');
    const pools: pg.Pool[] = [];
    const postgres = docker(
        'run',
        '--rm',
        '--detach',
        '--publish',
        '127.0.0.1::5432',
        '--env',
        'POSTGRES_PASSWORD=fixture',
        'postgres:16-alpine',
    );
    t.after(async () => {
        process.env = previous;
        try {
            await Promise.all(
                pools.filter((pool) => !pool.ended).map((pool) => pool.end()),
            );
        } finally {
            docker('rm', '--force', postgres);
        }
    });
    const pgUrl = `postgres://postgres:fixture@${docker('port', postgres, '5432/tcp')}/postgres`;
    const tables = await emulator(t);
    const admin = new pg.Pool({ connectionString: pgUrl });
    pools.push(admin);
    await ready(() => admin.query('select 1'));
    await admin.query(
        await readFile(
            new URL(
                '../../../packages/storage/src/migrations/0082_fine_living_tribunal.sql',
                import.meta.url,
            ),
            'utf8',
        ),
    );
    await admin.query(`
        create table events(id integer, type text, created_at timestamptz, payload text);
        insert into events values (987654321,'garden.create',now()-interval '2 minutes','private payload'),
            (2,'private',now(),'private payload'),(3,'garden.create',now()+interval '1 hour','future'),
            (4,'garden.create',now()-interval '4 hours','old');
        create role domain_reader login password 'fixture';
        grant select(id,type,created_at) on events to domain_reader;
    `);
    const url = new URL(pgUrl);
    url.username = 'domain_reader';
    Object.assign(process.env, {
        GREDICE_LIVE_DATABASE_URL: url.toString(),
        GREDICE_LIVE_INGEST_DATABASE_URL: pgUrl,
        GREDICE_LIVE_INGEST_MODE: 'buffered',
        GREDICE_LIVE_STORAGE: 'postgres',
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
    let acquisitions = 0;
    class ObservedPool extends pg.Pool {
        constructor(config: pg.PoolConfig) {
            super(config);
            pools.push(this);
            this.on('acquire', () => {
                acquisitions++;
            });
        }
    }
    t.mock.module('pg', { defaultExport: { ...pg, Pool: ObservedPool } });
    t.mock.module('next/cache', {
        namedExports: { unstable_cache: (query: unknown) => query },
    });
    let activeTables = tables;
    const roles: string[] = [];
    t.mock.module('../lib/live/liveTables.ts', {
        namedExports: {
            ...(await import('../lib/live/liveTables')),
            liveTables: (role: string) => {
                roles.push(role);
                return activeTables;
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
    const { GET: checkpoint } = await import(
        '../app/api/live/checkpoint/route'
    );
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
    assert.equal(
        (await checkpoint(new Request('http://localhost'))).status,
        401,
    );
    assert.equal((await (await checkpoint(cron)).json()).status, 'disabled');
    await t.test(
        'reconcile only missing legacy keys under an empty queue lease, then independently compare both stores',
        async (t) => {
            const isolated = await emulator(t);
            activeTables = isolated;
            process.env.GREDICE_LIVE_STORAGE = 'mirror';
            const { POST: reconcile } = await import(
                '../app/api/live/reconcile/route'
            );
            const bearer = randomBytes(32).toString('hex');
            const boundary = Date.now() - 60000;
            const configuration = `${boundary}.${Date.now() + 60000}.${createHash('sha256').update(bearer).digest('hex')}`;
            const call = (apply = false, host = 'status.gredice.com') =>
                reconcile(
                    new Request('https://fixture/', {
                        method: 'POST',
                        headers: {
                            host,
                            authorization: `Bearer ${bearer}`,
                            'x-status-reconcile': apply ? 'backfill' : 'check',
                        },
                    }),
                );
            process.env.STATUS_LIVE_RECONCILE = configuration;
            assert.equal((await call()).status, 401);
            process.env.VERCEL_ENV = 'production';
            assert.equal((await reconcile(cron)).status, 401);
            assert.equal(
                (await call(true, 'old-deployment.vercel.app')).status,
                401,
            );
            process.env.STATUS_LIVE_RECONCILE = configuration.replace(
                String(boundary),
                String(Date.now() + 60000),
            );
            assert.equal((await call()).status, 401);
            process.env.STATUS_LIVE_RECONCILE = configuration;
            const prefix = 'fixture:production:v1';
            redis('HSET', `${prefix}:pending`, 'fixture', 'orphan');
            assert.equal((await (await call(true)).json()).status, 'busy');
            redis('HDEL', `${prefix}:pending`, 'fixture');
            redis('SET', `${prefix}:flush`, 'other');
            assert.equal((await (await call(true)).json()).status, 'busy');
            assert.equal(redis('GET', `${prefix}:flush`), 'other');
            redis('DEL', `${prefix}:flush`);
            const time = new Date(
                Math.floor((Date.now() - 120000) / 60000) * 60000,
            );
            const old = activityDelivery(
                'github',
                'legacy',
                [
                    {
                        source: 'github',
                        type: 'github.push',
                        occurredAt: time,
                        eventCount: 5,
                    },
                ],
                time,
            );
            await admin.query(
                "insert into status_live_ingest_deliveries(id,source,received_at) values ($1,'github',$2)",
                [old.id, time],
            );
            await admin.query(
                "insert into status_live_events(id,source,type,occurred_at,event_count) values ($1,'github','github.push',$2,5)",
                [old.events[0].id, time],
            );
            assert.equal((await (await call()).json()).status, 'incomplete');
            assert.equal((await (await checkpoint(cron)).json()).published, 1);
            const submit = isolated.system.submitTransaction.bind(
                isolated.system,
            );
            const lost = t.mock.method(
                isolated.system,
                'submitTransaction',
                async (...args: Parameters<typeof submit>) => {
                    await submit(...args);
                    throw new Error('lost response');
                },
            );
            assert.equal((await call(true)).status, 503);
            lost.mock.restore();
            // The marker committed before the lost response. A flush between
            // passes cannot increment a restored bucket or block recovery.
            assert.deepEqual(
                await readAzureSystem(isolated.system, Date.now()),
                [],
            );
            assert.equal(
                (await storeAzureBatch(isolated.system, [old])).deliveries,
                0,
            );
            const applied = await (await call(true)).json();
            assert.equal(applied.inserted, 0);
            assert.equal(applied.deficits, 1);
            const checked = await (await call(true)).json();
            assert.equal(checked.status, 'matched');
            assert.equal(checked.markers, 1);
            assert.deepEqual(checked.totals, { github: 5, vercel: 0 });
            assert.doesNotMatch(JSON.stringify(checked), new RegExp(old.id));
            assert.equal(
                (await storeAzureBatch(isolated.system, [old])).deliveries,
                0,
            );
            process.env.GREDICE_LIVE_STORAGE = 'verify';
            assert.equal((await (await call(true)).json()).status, 'disabled');
            assert.equal((await (await call()).json()).status, 'matched');
            await admin.query(
                'update status_live_events set event_count=1 where id=$1',
                [old.events[0].id],
            );
            process.env.GREDICE_LIVE_STORAGE = 'mirror';
            assert.equal((await (await call(true)).json()).status, 'conflict');
            assert.equal(
                (
                    await pruneAzureSystem(
                        isolated.system,
                        time.getTime() + 7 * 24 * HOUR_MS + 1,
                    )
                ).deliveries,
                1,
            );
            await admin.query('delete from status_live_events where id=$1', [
                old.events[0].id,
            ]);
            await admin.query(
                'delete from status_live_ingest_deliveries where id=$1',
                [old.id],
            );
            process.env.VERCEL_ENV = 'test';
            delete process.env.STATUS_LIVE_RECONCILE;
            activeTables = tables;
            process.env.GREDICE_LIVE_STORAGE = 'postgres';
            acquisitions = 0;
        },
    );
    assert.equal((await github('private-first')).status, 202);
    process.env.GREDICE_LIVE_STORAGE = 'mirror';
    assert.equal((await vercel('sha1=')).status, 202);
    // A previous deployment checks only the literal header hash on retry.
    // It must see the pending record even when the new handler ran first.
    const previousId = activityDelivery('vercel', `sha1=${signature}`, []).id;
    assert.equal(redis('HEXISTS', 'fixture:test:v1:pending', previousId), 1);
    assert.equal((await vercel()).status, 202);
    const pending = () => redis('HLEN', 'fixture:test:v1:pending');
    assert.equal(pending(), 2);
    assert.equal(acquisitions, 0);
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
    assert.equal(
        (await admin.query('select * from status_live_ingest_deliveries'))
            .rowCount,
        2,
    );
    assert.equal((await (await flush(cron)).json()).deliveries, 2);
    assert.equal(pending(), 0);
    assert.equal(redis('EXISTS', `fixture:test:v1:live-seen:${previousId}`), 1);
    assert.equal(
        (
            await admin.query(
                'select 1 from status_live_ingest_deliveries where id = $1',
                [previousId],
            )
        ).rowCount,
        1,
    );
    assert.equal((await vercel()).status, 202);
    assert.equal(pending(), 0);
    assert.equal(
        (
            await admin.query(
                'select sum(event_count)::int as n from status_live_events',
            )
        ).rows[0].n,
        2,
    );
    // Compare the public projection of the two durable stores without Redis
    // masking differences. Remove even SELECT on system history for cutover.
    const poll = async () => (await feed()).json();
    redisOffline = true;
    await admin.query('grant select on status_live_events to domain_reader');
    const legacy = await poll();
    assert.equal(legacy.source, 'combined-events');
    await admin.query('revoke select on status_live_events from domain_reader');
    redisOffline = false;
    process.env.GREDICE_LIVE_STORAGE = 'azure';
    const before = acquisitions;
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
    assert.equal(acquisitions, before);
    assert.equal((await (await checkpoint(cron)).json()).published, 1);
    assert.equal((await (await checkpoint(cron)).json()).status, 'complete');
    assert.equal(acquisitions, before + 1);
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
    for (const event of legacy.events)
        assert.ok(
            durable.events.some((candidate: unknown) =>
                isDeepStrictEqual(candidate, event),
            ),
        );
    const failed = t.mock.method(tables.domain, 'listEntities', () => {
        throw new Error('private');
    });
    assert.equal((await poll()).sourceTotals.gredice, 0);
    failed.mock.restore();
    assert.equal(
        acquisitions,
        before + 1,
        'only the first checkpoint should acquire Postgres',
    );
    assert.ok(roles.includes('checkpoint') && roles.includes('writer'));
    for await (const row of tables.domain.listEntities())
        assert.doesNotMatch(JSON.stringify(row), /987654321|private|fixture/);
    const { POST: receive } = await import('../app/api/live/domain/route');
    const { domainPulse, domainSignature } = await import(
        '@gredice/js/liveActivity'
    );
    const { queryDomainEvents } = await import(
        '../lib/live/getLiveActivitySnapshot'
    );
    const cutoff = Date.now();
    const events = (await queryDomainEvents(new Date(cutoff))).map(domainPulse);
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
    assert.deepEqual(await (await send(`parity:${Date.now()}`)).json(), {
        matched: true,
        cutoff,
        count: 1,
    });
    process.env.STATUS_DOMAIN_READ = 'published';
    const after = acquisitions;
    assert.equal((await poll()).sourceTotals.gredice, 1);
    assert.equal((await (await checkpoint(cron)).json()).status, 'disabled');
    assert.equal((await send(`parity:${Date.now()}`)).status, 404);
    assert.equal(acquisitions, after);
    delete process.env.STATUS_DOMAIN_READ;
    redisOffline = false;
    process.env.GREDICE_LIVE_STORAGE = 'verify';
    assert.equal((await github('private-rollback')).status, 202);
    assert.equal((await (await flush(cron)).json()).deliveries, 1);
    assert.equal(
        (await admin.query('select * from status_live_ingest_deliveries'))
            .rowCount,
        3,
    );
});

test('versioned domain row survives lost ACKs, concurrent writers, hourly rollback and idle expiration', async (t) => {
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
    await checkpointDomain(domain, async () => [], cutoff);
    assert.deepEqual(await readAzureDomain(domain, cutoff), []);
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    process.env.STATUS_DOMAIN_READ = 'published';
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
    await checkpointDomain(domain, async () => [], cutoff + 6 * HOUR_MS);
    assert.deepEqual(await readPublication(domain), newest);
});
