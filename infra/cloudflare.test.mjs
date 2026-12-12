import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture } from './cloudflare/inventory.mjs';

const root = {
    id: 'one',
    name: 'gredice.com',
    type: 'A',
    ttl: 1,
    content: '192.0.2.1',
    proxied: false,
};

function fixture({ jurisdiction = 'eu', total = 5, extra = [] } = {}) {
    const pages = [
        [root, { name: 'arbi.gredice.com' }, { name: 'cdn.gredice.com' }],
        [
            { ...root, id: 'two', type: 'MX', priority: 10 },
            { ...root, meta: { managed_by_email_routing: true } },
            ...extra,
        ],
    ];
    return async (path, headers) => {
        if (path === '/zones?name=gredice.com&status=active') {
            return { result: [{ name: 'gredice.com', id: 'zone', account: { id: 'account' }, type: 'full' }] };
        }
        if (path.startsWith('/zones/zone/dns_records?')) {
            const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
            return {
                result: pages[page - 1],
                result_info: { page, total_pages: 2, total_count: total },
            };
        }
        assert.equal(headers['cf-r2-jurisdiction'], 'eu');
        const bucket = '/accounts/account/r2/buckets/gredice-cdn';
        if (path === bucket) {
            return { result: { name: 'gredice-cdn', jurisdiction, storage_class: 'InfrequentAccess' } };
        }
        assert.equal(path, bucket + '/domains/custom/cdn.gredice.com');
        return { result: { zoneId: 'zone', domain: 'cdn.gredice.com', enabled: true, minTLS: '1.2' } };
    };
}

test('reads all pages and excludes R2-managed, external and service records', async () => {
    const result = await capture(fixture());
    assert.deepEqual(Object.keys(result.records), ['A/gredice.com', 'MX/gredice.com/two']);
    assert.equal(result.bucket_class, 'InfrequentAccess');
    assert.equal(result.min_tls, '1.2');
});

test('rejects partial, out-of-scope, duplicate and unsupported records', async () => {
    await assert.rejects(capture(fixture({ total: 6 })), /Incomplete/);
    await assert.rejects(capture(fixture({ jurisdiction: 'default' })), /Unexpected bucket/);
    await assert.rejects(capture(fixture({ extra: [root] })), /Duplicate DNS/);
    await assert.rejects(capture(fixture({ extra: [{ ...root, name: 'elsewhere.test' }] })), /outside/);
    await assert.rejects(capture(fixture({ extra: [{ ...root, type: 'SRV' }] })), /unsupported/);
});
