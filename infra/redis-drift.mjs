// The Vercel Marketplace owns these Upstash instances. Only read their
// control-plane metadata. Never use Redis credentials or log API payloads.
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

const stores = {
    'gredice-silo': { eviction: false, autoUpgrade: true, prefix: 'GREDICE_SILO' },
    'plants-silo': { eviction: true, autoUpgrade: false, prefix: 'PLANTS_SILO' },
};
const clients = ['api', 'app'];
const environments = ['development', 'preview', 'production'];

function matchesLinks(links, inventory, name) {
    return Array.isArray(links) && links.length === clients.length &&
        clients.every(project => links.some(link =>
            link?.name === project &&
            link.projectId === inventory.projects[project] &&
            link.id === inventory.connections[name + '/' + project] &&
            link.envVarPrefix === stores[name].prefix &&
            Array.isArray(link.environments) &&
            isDeepStrictEqual(link.environments.toSorted(), environments)
        ));
}

function changes(store, inventory, name) {
    const { eviction, autoUpgrade } = stores[name];
    const expected = {
        ownerId: inventory.team,
        id: inventory.stores[name],
        name,
        type: 'integration',
        status: 'available',
    };
    const differences = Object.keys(expected).filter(key => store[key] !== expected[key]);
    if (store.product?.slug !== 'upstash-kv') differences.push('product');
    if (store.billingPlan?.id !== 'paid' || store.billingPlan?.name !== 'Pay As You Go') {
        differences.push('billingPlan');
    }
    const settings = { primaryRegion: 'fra1', readRegions: [], eviction, autoUpgrade, prodPack: false };
    for (const [key, value] of Object.entries(settings)) {
        if (!isDeepStrictEqual(store.metadata?.[key], value)) differences.push(key);
    }
    if (!matchesLinks(store.projectsMetadata, inventory, name)) differences.push('connections');
    return differences;
}

async function checkStore(name, inventory, token, request) {
    const url = new URL('https://api.vercel.com/v1/storage/stores/' + inventory.stores[name]);
    url.searchParams.set('teamId', inventory.team);
    for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await delay(attempt * 1000);
        try {
            const response = await request(url, {
                headers: { Authorization: 'Bearer ' + token },
                redirect: 'error',
                signal: AbortSignal.timeout(20000),
            });
            if (!response.ok) {
                if ((response.status === 429 || response.status >= 500) && attempt < 2) continue;
                return name + ' unavailable (HTTP ' + response.status + ')';
            }
            const { store } = await response.json();
            if (!store || typeof store !== 'object') return name + ' missing store metadata';
            const drift = changes(store, inventory, name);
            return drift.length ? name + ' drift in ' + drift.join(', ') : null;
        } catch {
            // Diagnostics may contain private inventory, headers or response data.
            if (attempt === 2) return name + ' request or response failed';
        }
    }
}

export async function checkRedis(inventory, token, request = fetch) {
    if (!token?.trim()) throw new Error('VERCEL_API_TOKEN is required.');
    const ids = [inventory?.team, ...clients.map(client => inventory?.projects?.[client])];
    for (const name of Object.keys(stores)) {
        ids.push(inventory?.stores?.[name]);
        for (const client of clients) ids.push(inventory?.connections?.[name + '/' + client]);
    }
    if (ids.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) ||
        new Set(ids).size !== ids.length) {
        throw new Error('Invalid Redis inventory.');
    }
    const failures = await Promise.all(Object.keys(stores).map(name =>
        checkStore(name, inventory, token, request)
    ));
    return failures.filter(Boolean);
}

if (import.meta.main) {
    try {
        const { inventory } = JSON.parse(await readFile(process.argv[2], 'utf8'));
        const failures = await checkRedis(inventory, process.env.VERCEL_API_TOKEN);
        if (failures.length) {
            for (const failure of failures) console.error(failure);
            process.exitCode = 1;
        } else {
            console.log('Both Redis stores and their project connections match the approved configuration.');
        }
    } catch {
        console.error('Redis check failed. Verify the private inventory and VERCEL_API_TOKEN.');
        process.exitCode = 1;
    }
}
