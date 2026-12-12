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

function fixture({ jurisdiction = 'eu', total = 5, extra = [], otherAccount = 'account', rules = 2 } = {}) {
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
        for (const name of ['gredice.hr', 'gredice.link']) {
            if (path === '/zones?name=' + name + '&status=active') {
                return { result: [{ name, id: name, account: { id: otherAccount }, type: 'full', paused: false }] };
            }
            if (path === '/zones/' + name + '/dns_records?per_page=100&page=1') {
                return {
                    result: [{ ...root, name, id: name }],
                    result_info: { page: 1, total_pages: 1, total_count: 1 },
                };
            }
        }
        const phase = 'http_request_dynamic_redirect';
        if (path === '/zones/gredice.hr/rulesets/phases/' + phase + '/entrypoint') {
            return { result: { id: 'redirects', kind: 'zone', phase, rules: Array(rules).fill({ action: 'redirect' }) } };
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
    assert.equal(result.additional_records['A/gredice.hr'].zone, 'gredice.hr');
    assert.equal(result.additional_records['A/gredice.link'].zone, 'gredice.link');
    assert.equal(result.hr_redirects, 'redirects');
});

test('rejects partial, out-of-scope, duplicate and unsupported records', async () => {
    await assert.rejects(capture(fixture({ otherAccount: 'unrelated' })), /Unexpected zone/);
    await assert.rejects(capture(fixture({ rules: 3 })), /redirect rules/);
    await assert.rejects(capture(fixture({ total: 6 })), /Incomplete/);
    await assert.rejects(capture(fixture({ jurisdiction: 'default' })), /Unexpected bucket/);
    await assert.rejects(capture(fixture({ extra: [root] })), /Duplicate DNS/);
    await assert.rejects(capture(fixture({ extra: [{ ...root, name: 'elsewhere.test' }] })), /outside/);
    await assert.rejects(capture(fixture({ extra: [{ ...root, type: 'SRV' }] })), /unsupported/);
});

test('checks EU-only R2 metadata and reports restrictive or permissive drift without payloads', async () => {
    const { checkBucket } = await import('./cloudflare/r2-drift.mjs');
    const account = 'a'.repeat(32);
    const paths = [];
    const result = await checkBucket(account, async (path, headers) => {
        assert.equal(headers['cf-r2-jurisdiction'], 'eu');
        const key = path.replace('/accounts/' + account + '/r2/buckets/gredice-cdn/', '');
        paths.push(key);
        if (key === 'cors') return { result: { rules: [{ allowed: { methods: ['PUT'], origins: ['*'] } }] } };
        if (key === 'lifecycle') return { result: { rules: [] } };
        if (key === 'domains/managed') return { result: { enabled: true, domain: 'private' } };
        if (key === 'sippy') throw new Error('private');
        return { result: { rules: [] } };
    });
    assert.deepEqual(paths.sort(), ['cors', 'domains/managed', 'lifecycle', 'lock', 'sippy']);
    assert.deepEqual(result, ['R2 drift in cors', 'R2 drift in lifecycle', 'R2 read failed for sippy', 'R2 drift in domains/managed']);
});
