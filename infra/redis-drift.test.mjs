import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRedis } from './redis-drift.mjs';

const inventory = {
    team: 'team_1',
    projects: { api: 'project1', app: 'project2' },
    stores: { 'gredice-silo': 'store_1', 'plants-silo': 'store_2' },
    connections: {
        'gredice-silo/api': 'link1',
        'gredice-silo/app': 'link2',
        'plants-silo/api': 'link3',
        'plants-silo/app': 'link4',
    },
};

function fixture(edit) {
    return async (url, options) => {
        assert.equal(url.origin, 'https://api.vercel.com');
        assert.equal(url.searchParams.get('teamId'), inventory.team);
        assert.equal(options.headers.Authorization, 'Bearer private');
        assert.equal(options.redirect, 'error');
        assert.equal(options.method ?? 'GET', 'GET');
        const plants = url.pathname.endsWith('/store_2');
        const name = plants ? 'plants-silo' : 'gredice-silo';
        const id = inventory.stores[name];
        assert.equal(url.pathname, '/v1/storage/stores/' + id);
        const store = {
            name, id, type: 'integration', status: 'available', ownerId: inventory.team,
            product: { slug: 'upstash-kv' },
            billingPlan: { id: 'paid', name: 'Pay As You Go' },
            metadata: {
                primaryRegion: 'fra1', readRegions: [], eviction: plants, autoUpgrade: !plants, prodPack: false,
            },
            projectsMetadata: ['app', 'api'].map(project => ({
                name: project,
                id: inventory.connections[name + '/' + project],
                projectId: inventory.projects[project],
                envVarPrefix: plants ? 'PLANTS_SILO' : 'GREDICE_SILO',
                environments: ['production', 'development', 'preview'],
            })),
        };
        edit?.(store);
        return Response.json({ store });
    };
}

test('reads both stores and compares unordered connections and environments', async () => {
    const seen = [];
    assert.deepEqual(await checkRedis(inventory, 'private', fixture(s => seen.push(s.name))), []);
    assert.deepEqual(seen.sort(), ['gredice-silo', 'plants-silo']);
});

test('reports changes and missing properties without disclosing response values', async () => {
    const failures = await checkRedis(inventory, 'private', fixture(store => {
        if (store.name === 'gredice-silo') {
            store.metadata.eviction = true;
            delete store.metadata.autoUpgrade;
            store.projectsMetadata[0].environments.pop();
        } else {
            store.ownerId = 'private';
            store.product.slug = 'private';
            store.metadata.readRegions.push('private');
            store.billingPlan.id = 'private';
        }
    }));
    assert.deepEqual(failures, [
        'gredice-silo drift in eviction, autoUpgrade, connections',
        'plants-silo drift in ownerId, product, billingPlan, readRegions',
    ]);
});

test('detects an extra connection, changed prefix and replacement store', async () => {
    const failures = await checkRedis(inventory, 'private', fixture(store => {
        store.id = 'replaced';
        if (store.name === 'plants-silo') store.projectsMetadata[1].envVarPrefix = 'other';
        else store.projectsMetadata.push(store.projectsMetadata[1]);
    }));
    assert.equal(failures.length, 2);
    for (const failure of failures) assert.match(failure, /id, connections/);
});

test('fails closed on missing inventory, auth failures and incomplete responses', async () => {
    await assert.rejects(checkRedis(inventory, '', fixture()), /VERCEL_API_TOKEN/);
    await assert.rejects(checkRedis({ ...inventory, stores: {} }, 'private', fixture()), /inventory/);
    const failures = await checkRedis(inventory, 'private', async url =>
        url.pathname.endsWith('/store_1') ? new Response('private', { status: 403 }) : Response.json({})
    );
    assert.deepEqual(failures, ['gredice-silo unavailable (HTTP 403)', 'plants-silo missing store metadata']);
});
