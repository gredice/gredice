import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptSystemActivity } from './acceptSystemActivity';
import { activityDelivery } from './activityDelivery';
import { storeAzureBatch } from './azureSystemActivity';
import { getLiveActivitySnapshot } from './getLiveActivitySnapshot';
import { liveStorage } from './liveStorage';
import { liveTables, transact } from './liveTables';

test('live migration stages are explicit and fail closed before any I/O', async (t) => {
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    delete process.env.GREDICE_LIVE_STORAGE;
    delete process.env.GREDICE_LIVE_INGEST_MODE;
    assert.equal(liveStorage().stage, 'postgres');
    process.env.GREDICE_LIVE_STORAGE = 'azure';
    assert.throws(liveStorage);
    assert.equal(
        await acceptSystemActivity('github', 'fixture', []),
        'unavailable',
    );
    process.env.GREDICE_LIVE_INGEST_MODE = 'buffered';
    for (const [stage, readAzure, writeAzure, writePostgres] of [
        ['postgres', false, false, true],
        ['mirror', false, true, true],
        ['verify', true, true, true],
        ['azure', true, true, false],
    ] as const) {
        process.env.GREDICE_LIVE_STORAGE = stage;
        assert.deepEqual(liveStorage(), {
            stage,
            buffered: true,
            readAzure,
            writeAzure,
            writePostgres,
        });
    }
    delete process.env.STATUS_LIVE_AZURE_WRITER_ID;
    assert.equal(
        await acceptSystemActivity('vercel', 'fixture', []),
        'unavailable',
    );
    process.env.GREDICE_LIVE_STORAGE = 'bad-mode';
    assert.equal((await getLiveActivitySnapshot()).source, 'unavailable');
    assert.equal(
        await acceptSystemActivity('github', 'fixture', []),
        'unavailable',
    );
});

test('the live SDK signs only for the selected production identity, independently of probes', async (t) => {
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    const payload = Buffer.from(
        JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    Object.assign(process.env, {
        STATUS_AZURE_TENANT_ID: 'tenant',
        STATUS_AZURE_READER_ID: 'probe-reader',
        STATUS_AZURE_WRITER_ID: 'probe-writer',
        STATUS_LIVE_AZURE_READER_ID: 'live-reader',
        STATUS_LIVE_AZURE_WRITER_ID: 'live-writer',
        STATUS_LIVE_AZURE_CHECKPOINT_ID: 'live-checkpoint',
        VERCEL_OIDC_TOKEN: `test.${payload}.unused`,
    });
    const exchange = t.mock.method(
        globalThis,
        'fetch',
        async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
            assert.equal(
                String(input),
                'https://login.microsoftonline.com/tenant/oauth2/v2.0/token',
            );
            assert.ok(init?.body instanceof URLSearchParams);
            assert.equal(
                init.body.get('scope'),
                'https://storage.azure.com/.default',
            );
            assert.equal(
                init.body.get('client_assertion'),
                process.env.VERCEL_OIDC_TOKEN,
            );
            return Response.json({ access_token: init.body.get('client_id') });
        },
    );
    for (const role of ['reader', 'writer', 'checkpoint'] as const) {
        const { system, domain } = liveTables(role);
        for (const table of role === 'reader'
            ? [system, domain]
            : [role === 'writer' ? system : domain]) {
            table.pipeline.addPolicy(
                {
                    name: 'fixtureTransport',
                    async sendRequest(request) {
                        const url = new URL(request.url);
                        assert.equal(
                            url.origin,
                            'https://gredicestatus.table.core.windows.net',
                        );
                        assert.ok(
                            url.pathname.startsWith(
                                table === domain
                                    ? '/LiveDomainActivity('
                                    : '/LiveSystemActivity(',
                            ),
                        );
                        assert.equal(
                            request.headers.get('authorization'),
                            `Bearer live-${role}`,
                        );
                        throw new Error('intercepted');
                    },
                },
                { afterPhase: 'Sign' },
            );
            await assert.rejects(
                table.getEntity('test', 'test'),
                /intercepted/,
            );
        }
    }
    assert.equal(exchange.mock.callCount(), 3);
});

test('invalid buffered identities and incomplete batch responses never count as a commit', async (t) => {
    const { system } = liveTables('writer');
    const send = t.mock.method(system, 'submitTransaction', async () => ({
        status: 202,
        subResponses: [],
    }));
    const now = new Date('2026-12-15T10:00:00Z');
    const delivery = activityDelivery(
        'github',
        'test',
        [
            {
                source: 'github',
                type: 'github.push',
                occurredAt: now,
                eventCount: 1,
            },
        ],
        now,
    );
    delivery.events[0].id = 'a'.repeat(43);
    await assert.rejects(
        storeAzureBatch(system, [delivery], now.getTime()),
        /Invalid activity minute/,
    );
    await assert.rejects(
        storeAzureBatch(system, Array(51).fill(delivery)),
        /too large/,
    );
    assert.equal(send.mock.callCount(), 0);
    await assert.rejects(
        transact(
            system,
            [['create', { partitionKey: 'test', rowKey: 'test' }]],
            AbortSignal.timeout(100),
        ),
        /Incomplete/,
    );
});
