import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as collect } from '../../app/api/status/probe/route';
import { GET as feed } from '../../app/api/status/route';
import { defaultServices } from './defaultServices';
import { getStatusPageData } from './getStatusPageData';
import type { Observation } from './observations';

test('scheduled writes and public reads use separate identities and agree without provider fallback', async (t) => {
    const previous = { ...process.env };
    t.after(() => {
        process.env = previous;
    });
    const payload = Buffer.from(
        JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url');
    Object.assign(process.env, {
        STATUS_AZURE_READER_ID: 'reader',
        STATUS_AZURE_WRITER_ID: 'writer',
        STATUS_AZURE_TENANT_ID: 'tenant',
        VERCEL_OIDC_TOKEN: `test.${payload}.unused`,
        CRON_SECRET: 'test-cron',
    });
    const rows = new Map<string, Observation>();
    let unavailable = false;
    let probes = 0;
    const hosts = new Set<string>();
    t.mock.method(
        globalThis,
        'fetch',
        async (input: string, init: RequestInit) => {
            const url = new URL(input);
            hosts.add(url.hostname);
            if (url.hostname === 'login.microsoftonline.com') {
                assert.ok(init.body instanceof URLSearchParams);
                return unavailable
                    ? new Response('private failure', { status: 503 })
                    : Response.json({
                          access_token: init.body.get('client_id'),
                      });
            }
            if (url.hostname === 'gredicestatus.table.core.windows.net') {
                const auth = new Headers(init.headers).get('authorization');
                if (init.method === 'POST') {
                    assert.equal(auth, 'Bearer writer');
                    const row = JSON.parse(String(init.body));
                    assert.doesNotMatch(
                        JSON.stringify(row),
                        /private|test-cron|Bearer/,
                    );
                    if (rows.has(row.PartitionKey))
                        return new Response(null, { status: 409 });
                    rows.set(row.PartitionKey, row);
                    return new Response(null, { status: 204 });
                }
                if (url.searchParams.has('$select')) {
                    assert.equal(auth, 'Bearer writer');
                    return Response.json({ value: [] });
                }
                assert.equal(auth, 'Bearer reader');
                const filter = url.searchParams.get('$filter');
                return Response.json({
                    value: [...rows.values()].filter((row) =>
                        filter?.startsWith(
                            `PartitionKey eq '${row.PartitionKey}'`,
                        ),
                    ),
                });
            }
            probes++;
            const service = defaultServices.find((item) => item.url === input);
            assert.ok(service);
            return new Response('private response', {
                status: service.id === 'app' ? 401 : 200,
            });
        },
    );

    const run = await collect(
        new Request('https://status.gredice.com/api/status/probe', {
            headers: { authorization: 'Bearer test-cron' },
        }),
    );
    assert.equal(run.status, 200);
    assert.equal((await run.json()).inserted, 6);
    assert.ok(rows.has('heartbeat'));
    const page = await getStatusPageData();
    assert.equal(page.overallStatus, 'operational');
    const json = await feed();
    assert.deepEqual(await json.json(), page);
    assert.equal(json.headers.get('cache-control'), 'no-store');
    assert.equal(probes, 6);
    assert.equal(hosts.size, 8);

    unavailable = true;
    const failed = await getStatusPageData();
    assert.equal(failed.overallStatus, 'unknown');
    assert.ok(failed.sourceError);
    assert.doesNotMatch(JSON.stringify(failed), /private/);
    const log = t.mock.method(console, 'error', () => undefined);
    const retry = await collect(
        new Request('https://status.gredice.com/api/status/probe', {
            headers: { authorization: 'Bearer test-cron' },
        }),
    );
    assert.equal(retry.status, 503);
    assert.doesNotMatch(JSON.stringify(log.mock.calls), /private/);
    assert.equal(probes, 6);
});
