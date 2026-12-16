import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import test from 'node:test';
import {
    backfillPublishedPriceLists,
    events,
    getPublishedPriceList,
    publishPublicPriceList,
} from '@gredice/storage';
import { inArray } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('private price archive mirrors committed public events and bypasses database reads only for verified historical hits', async (t) => {
    const db = createTestDb();
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    // The production catalog requires a Redis directory cache. Return misses.
    const cache = createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        res.end(JSON.stringify(JSON.parse(body).map(() => ({ result: null }))));
    });
    await new Promise<void>((resolve) => cache.listen(0, '127.0.0.1', resolve));
    t.after(() => {
        cache.close();
    });
    const address = cache.address();
    assert.ok(address && typeof address !== 'string');
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        PLANTS_SILO_KV_REST_API_URL: `http://127.0.0.1:${address.port}`,
        PLANTS_SILO_KV_REST_API_TOKEN: 'test',
        PRICE_LIST_AZURE_CLIENT_ID: randomUUID(),
        PRICE_LIST_AZURE_TENANT_ID: randomUUID(),
        VERCEL_OIDC_TOKEN: 'test-only',
    };
    const blobs = new Map<number, { headers: Headers; csv: string }>();
    let offline = false;
    const fetches = t.mock.method(
        globalThis,
        'fetch',
        async (url: string, options: RequestInit) => {
            assert.equal(options.cache, 'no-store');
            assert.equal(options.redirect, 'error');
            assert.ok(options.signal);
            if (
                url ===
                `https://login.microsoftonline.com/${process.env.PRICE_LIST_AZURE_TENANT_ID}/oauth2/v2.0/token`
            ) {
                assert.equal(
                    new URLSearchParams(String(options.body)).get(
                        'client_assertion',
                    ),
                    'test-only',
                );
                return Response.json({
                    access_token: 'test-price',
                    expires_in: 3600,
                });
            }
            const match =
                /^https:\/\/grediceprices\.blob\.core\.windows\.net\/published-price-lists\/(\d+)\.csv$/.exec(
                    url,
                );
            assert.ok(match);
            const id = Number(match[1]);
            const headers = new Headers(options.headers);
            assert.equal(headers.get('authorization'), 'Bearer test-price');
            if (offline) throw new Error('test outage');
            const prior = blobs.get(id);
            if (options.method === 'PUT') {
                assert.equal(headers.get('if-none-match'), '*');
                if (prior) return new Response(null, { status: 412 });
                const csv = String(options.body);
                headers.set('content-length', String(Buffer.byteLength(csv)));
                blobs.set(id, { headers, csv });
                return new Response(null, { status: 201 });
            }
            return prior
                ? new Response(prior.csv, { headers: prior.headers })
                : new Response(null, { status: 404 });
        },
    );
    const publication = {
        type: 'pricing.catalog.published',
        aggregateId: 'public-service-price-list',
        version: 1,
        createdAt: new Date('2025-01-01T12:00:00Z'),
        data: { csv: '\uFEFF"Čili";"2.50"\r\n', day: '2025-01-01' },
    };
    const rows = await db
        .insert(events)
        .values([
            { ...publication, type: 'private' },
            { ...publication, aggregateId: 'other' },
            ...Array.from({ length: 9 }, () => publication),
        ])
        .returning();
    const ids = rows.map((row) => row.id);
    t.after(async () => {
        await db.delete(events).where(inArray(events.id, ids));
    });
    const [privateEvent, other, first] = rows;
    const original = await getPublishedPriceList(first.id);
    assert.ok(original);
    assert.equal(original.csv, publication.data.csv);
    assert.match(original.filename, /20250101T120000000Z.csv$/);
    const page = await backfillPublishedPriceLists();
    assert.deepEqual(page, {
        verified: ids.slice(-8).reverse(),
        created: 8,
        next: rows[3].id,
    });
    assert.ok(page.next);
    const tail = await backfillPublishedPriceLists(page.next);
    assert.equal(tail.verified[0], first.id);
    assert.ok(!blobs.has(privateEvent.id) && !blobs.has(other.id));
    assert.equal((await backfillPublishedPriceLists()).created, 0);
    const queries = t.mock.method(db._.session, 'prepareQuery');
    fetches.mock.resetCalls();
    for (const id of [NaN, 0, -1, 1.2, 2147483648])
        assert.equal(await getPublishedPriceList(id), null);
    assert.equal(fetches.mock.callCount(), 0);
    assert.deepEqual(await getPublishedPriceList(first.id), original);
    assert.equal(fetches.mock.callCount(), 1);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal((await getPublishedPriceList())?.id, rows.at(-1)?.id);
    assert.equal(fetches.mock.callCount(), 1);
    assert.equal(await getPublishedPriceList(privateEvent.id), null);
    const saved = blobs.get(first.id);
    assert.ok(saved);
    saved.headers.set('x-ms-meta-publication', String(other.id));
    assert.deepEqual(await getPublishedPriceList(first.id), original);
    saved.headers.set('x-ms-meta-publication', String(first.id));
    saved.csv = saved.csv.replace('2.50', '9.99');
    assert.deepEqual(await getPublishedPriceList(first.id), original);
    await assert.rejects(backfillPublishedPriceLists(page.next));
    offline = true;
    const committed = await publishPublicPriceList();
    ids.push(committed.id);
    assert.ok(!blobs.has(committed.id));
    assert.deepEqual(await getPublishedPriceList(committed.id), committed);
    assert.deepEqual(await getPublishedPriceList(), committed);
    offline = false;
    assert.deepEqual(await publishPublicPriceList(), committed);
    assert.equal(blobs.get(committed.id)?.csv, committed.csv);
    queries.mock.resetCalls();
    assert.deepEqual(await getPublishedPriceList(committed.id), committed);
    assert.equal(queries.mock.callCount(), 0);
    process.env.VERCEL_ENV = 'preview';
    fetches.mock.resetCalls();
    assert.deepEqual(await getPublishedPriceList(first.id), original);
    assert.equal(fetches.mock.callCount(), 0);
    await assert.rejects(backfillPublishedPriceLists());
});
