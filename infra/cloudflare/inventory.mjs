// Take one private snapshot for review before import. Never refresh it in CI.
import { writeFile } from 'node:fs/promises';

export async function capture(get) {
    const { result: zones } = await get('/zones?name=gredice.com&status=active');
    const [zone] = zones;
    if (zones.length !== 1 || zone.name !== 'gredice.com' || zone.type !== 'full') {
        throw new Error('Expected exactly one active full gredice.com zone.');
    }

    const account = zone.account.id;
    const r2 = '/accounts/' + account + '/r2/buckets/gredice-cdn';
    const jurisdiction = { 'cf-r2-jurisdiction': 'eu' };
    const { result: bucket } = await get(r2, jurisdiction);
    const { result: cdn } = await get(r2 + '/domains/custom/cdn.gredice.com', jurisdiction);
    if (bucket.name !== 'gredice-cdn' || bucket.jurisdiction !== 'eu' ||
        cdn.zoneId !== zone.id || cdn.domain !== 'cdn.gredice.com' || !cdn.enabled) {
        throw new Error('Unexpected bucket, jurisdiction or CDN domain.');
    }

    const records = await captureRecords(get, zone);
    const additional_zones = {};
    const additional_records = {};
    for (const name of ['gredice.hr', 'gredice.link']) {
        const { result } = await get('/zones?name=' + name + '&status=active');
        const [other] = result;
        if (result.length !== 1 || other.name !== name || other.account.id !== account ||
            other.type !== 'full' || other.paused !== false) {
            throw new Error('Unexpected zone or account for ' + name);
        }
        additional_zones[name] = other.id;
        for (const [key, record] of Object.entries(await captureRecords(get, other))) {
            additional_records[key] = { ...record, zone: name };
        }
    }
    const phase = 'http_request_dynamic_redirect';
    const { result: redirects } = await get(
        '/zones/' + additional_zones['gredice.hr'] + '/rulesets/phases/' + phase + '/entrypoint',
    );
    if (!redirects.id || redirects.phase !== phase || redirects.kind !== 'zone' ||
        redirects.rules?.length !== 2 || redirects.rules.some(rule => rule.action !== 'redirect')) {
        throw new Error('Review the gredice.hr redirect rules before importing.');
    }

    return {
        account,
        zone: zone.id,
        bucket_class: bucket.storage_class ?? 'Standard',
        min_tls: cdn.minTLS,
        ciphers: cdn.ciphers,
        records,
        additional_zones,
        additional_records,
        hr_redirects: redirects.id,
    };
}

async function captureRecords(get, zone) {
    const records = {};
    let skipped = 0;
    for (let page = 1; ; page++) {
        const { result, result_info: info } = await get(
            '/zones/' + zone.id + '/dns_records?per_page=100&page=' + page,
        );
        if (!info || info.page !== page || !Number.isInteger(info.total_pages) || info.total_pages < page) {
            throw new Error('Missing DNS pagination metadata.');
        }
        for (const record of result) {
            const { id, name, type, content, ttl, proxied, priority, comment, tags, meta } = record;
            if (name !== zone.name && !name.endsWith('.' + zone.name)) {
                throw new Error('Record outside the selected zone.');
            }
            // R2, Arbi and provider-managed records have separate owners.
            if (name === 'cdn.gredice.com' || name === 'arbi.gredice.com' ||
                Object.entries(meta ?? {}).some(([key, value]) => key.startsWith('managed_by_') && value)) {
                skipped++;
                continue;
            }
            if (!['A', 'AAAA', 'CNAME', 'TXT', 'MX'].includes(type)) {
                throw new Error('Review unsupported DNS record type ' + type);
            }
            const key = [type, name, ...(['A', 'CNAME'].includes(type) ? [] : [id])].join('/');
            if (Object.hasOwn(records, key)) throw new Error('Duplicate DNS key, review before import.');
            records[key] = { id, name, type, content, ttl, proxied, priority, comment, tags };
        }
        if (page === info.total_pages) {
            if (Object.keys(records).length + skipped !== info.total_count || !Object.keys(records).length) {
                throw new Error('Incomplete DNS inventory.');
            }
            break;
        }
    }

    return records;
}

export async function cloudflareGet(path, headers = {}) {
    const token = process.env.CLOUDFLARE_API_TOKEN;
    if (!token) throw new Error('CLOUDFLARE_API_TOKEN is required.');
    const response = await fetch('https://api.cloudflare.com/client/v4' + path, {
        headers: { Authorization: 'Bearer ' + token, ...headers },
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('Cloudflare request failed, HTTP ' + response.status);
    const data = await response.json();
    if (!data.success) throw new Error('Cloudflare rejected the request.');
    return data;
}

if (import.meta.main) {
    const token = process.env.CLOUDFLARE_API_TOKEN;
    const destination = process.argv[2];
    if (!token || !destination?.endsWith('.tfvars.json')) {
        throw new Error('Set CLOUDFLARE_API_TOKEN and supply an unused .tfvars.json path.');
    }

    const inventory = await capture(cloudflareGet);
    await writeFile(destination, JSON.stringify({ inventory }, null, 2) + '\n', {
        flag: 'wx',
        mode: 0o600,
    });
    console.log('DNS records selected', Object.keys(inventory.records).length + Object.keys(inventory.additional_records).length);
}
