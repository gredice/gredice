import assert from 'node:assert/strict';
import test from 'node:test';
import { cacheKeys } from '../src/cache/directoriesCached';
import { publicReadCached } from '../src/cache/publicReadCache';
import {
    publicCatalogTables,
    publicGardenTables,
    publicProfileTables,
} from '../src/cache/publicReadTables';
import { redisFailFastClient } from '../src/cache/redisCache';

// Exercise the real key selection and codec even on runners without redis-server.
// The integration suite covers the Lua scripts and changing revisions.
test('only compatible production projections share payloads across builds', async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        TEST_ENV: '1',
        GREDICE_TEST_PUBLIC_CACHE: '1',
        POSTGRES_URL: 'postgres://fixture-pooler.example.test/catalog',
        GREDICE_SILO_KV_REST_API_URL: 'http://127.0.0.1:1',
        GREDICE_SILO_KV_REST_API_TOKEN: 'test-only',
        PLANTS_SILO_KV_REST_API_URL: 'http://127.0.0.1:2',
        PLANTS_SILO_KV_REST_API_TOKEN: 'test-only',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'deploy-a',
        VERCEL_GIT_COMMIT_SHA: 'commit-a',
    };
    const primary = redisFailFastClient('gredice', { timeoutMs: 2000 });
    const witness = redisFailFastClient('plants', { timeoutMs: 2000 });
    assert.ok(primary && witness);
    const payloads = new Map<string, unknown>();
    t.mock.method(witness, 'eval', async () => ['epoch/secondary']);
    const probes = t.mock.method(
        primary,
        'eval',
        async (_script: string, [, payload]: string[], args: unknown[]) => {
            if (args.length === 5) {
                payloads.set(payload, args[3]);
                return 1;
            }
            return payloads.has(payload)
                ? ['epoch/primary', 'epoch/secondary', payloads.get(payload)]
                : ['epoch/primary'];
        },
    );

    const key = cacheKeys.entityTypeName('plant');
    const outlet = [
        'outlet_offers',
        'outlet_offer_reservations',
        'events:outlet',
    ];
    const contributors = [
        'community_edit_requests',
        'community_edit_request_changes',
        'users',
    ];
    const counts = [
        'gardens',
        'raised_beds',
        'raised_bed_fields',
        'events:garden',
    ];
    const cards = [
        'gardens',
        'accounts',
        'users',
        'account_users',
        'account_achievements',
        'garden_likes',
        'garden_previews',
    ];
    type Projection = [string, readonly string[]];
    const userId = 'b8af4fa0-88e1-433c-8e89-4b237b6fa2f2';
    const profile = `profile:v2:${userId}`;
    const leaderboard = 'users:public-leaderboard:v1';
    // Pin the reviewed set independently of future changes to publicProfileTables.
    const reviewedProfileTables = [
        'accounts',
        'users',
        'account_users',
        'account_achievements',
        'gardens',
        'garden_previews',
        'community_edit_requests',
        'community_edit_request_changes',
        'entities',
        'entity_types',
        'entity_type_categories',
        'attribute_values',
        'attribute_definitions',
        'attribute_definition_categories',
        'entity_search_documents',
    ];
    const shared: Projection[] = [
        [key, publicCatalogTables],
        [
            'delivery-slots:v1:[20802,31,null,null,["scheduled","closed","archived"]]',
            ['time_slots', 'pickup_locations'],
        ],
        [
            'delivery-slots:v1:[20802,33,"delivery",42,["scheduled"]]',
            ['pickup_locations', 'time_slots'],
        ],
        [
            'delivery-slots:v1:[20802,1,"pickup",7,["scheduled","archived"]]',
            ['time_slots', 'pickup_locations'],
        ],
        [cacheKeys.entityTypeName('plantSort'), publicCatalogTables],
        ['cms:published-slugs:v1', ['cms_pages']],
        ['cms:news-list:v2', ['cms_pages']],
        ['cms:news-article:v1:novosti/blog-post', ['cms_pages']],
        ['cms:news-article:v1:novosti/sto-je-novo/v2', ['cms_pages']],
        [`cms:news-article:v1:novosti/${'x'.repeat(192)}`, ['cms_pages']],
        ['outlet-public-inventory:v1', outlet],
        ['community-contributors:v2:1024:0', contributors],
        ['community-contributors:v2:32:64', contributors],
        ['community-contributors:v2:entity:65', contributors],
        ['garden:public-ids:v1', ['gardens']],
        ['garden:public-card-index:v1', cards],
        ['garden:public-card:v1:42', cards],
        ['garden:public-cards:v1:[24,null,null,null]', cards],
        ['garden:public-counts:v1:5,42', counts],
        ['garden:featured-ids:v1', [...counts, 'users', 'garden_likes']],
        ['garden:featured-summaries:v1', [...counts, ...cards]],
        [
            'garden:public-sitemap:v1',
            [
                'gardens',
                'garden_blocks',
                'garden_stacks',
                'raised_beds',
                'raised_bed_plantings',
            ],
        ],
        [
            'statistics:plants:v1',
            ['entities', 'entity_types', 'events:plant-placements'],
        ],
        [profile, reviewedProfileTables],
        [leaderboard, reviewedProfileTables],
    ];
    const isolated: Projection[] = [
        [key, ['entities']],
        [
            'delivery-slots:v1:[20802,33,"delivery",42,["scheduled"]]',
            ['time_slots'],
        ],
        [
            'delivery-slots:v2:[20802,33,"delivery",42,["scheduled"]]',
            ['time_slots', 'pickup_locations'],
        ],
        [
            'delivery-slots:v1:[20802,34,"delivery",42,["scheduled"]]',
            ['time_slots', 'pickup_locations'],
        ],
        [
            'delivery-slots:v1:[20802,1,"pickup",7,["archived"]]',
            ['time_slots', 'pickup_locations'],
        ],
        [
            'delivery-slots:v1:[20802,1,"pickup",7,["scheduled"],"private"]',
            ['time_slots', 'pickup_locations'],
        ],
        [cacheKeys.entityTypeName('unreviewed'), publicCatalogTables],
        ['cms:published-slugs:v2', ['cms_pages']],
        ['cms:news-list:v3', ['cms_pages']],
        ['cms:news-list:v2', ['cms_pages', 'users']],
        ['cms:news-article:v1:novosti/blog-post', ['cms_pages', 'users']],
        ['cms:news-article:v2:novosti/blog-post', ['cms_pages']],
        ['cms:news-article:v1:novosti/sto-je-novo', ['cms_pages']],
        ['cms:news-article:v1:novosti/archive-filter', ['cms_pages']],
        ['cms:news-article:v1:novosti/nested/blog', ['cms_pages']],
        ['cms:news-article:v1:novosti/blog?preview', ['cms_pages']],
        ['cms:news-article:v1:novosti/BLOG', ['cms_pages']],
        [`cms:news-article:v1:novosti/${'x'.repeat(193)}`, ['cms_pages']],
        [cacheKeys.cmsPagesList('draft'), ['cms_pages']],
        ['outlet-public-inventory', outlet],
        ['outlet-public-inventory:v2', outlet],
        ['outlet-public-inventory:v1', outlet.slice(0, 2)],
        ['outlet-public-inventory:v1', [...outlet, 'accounts']],
        ['community-contributors:v2:entity:65:private', contributors],
        ['community-contributors:v2:16:0', contributors],
        ['garden:public-ids:v1', cards],
        ['garden:public-card-index:v1', counts],
        ['garden:public-card-index:v2', cards],
        ['garden:public-card:v1:42', counts],
        ['garden:public-cards:v1:[24,null,null,42]', cards],
        ['garden:public-counts:v1:5,42,private', counts],
        ['garden:public-scene:v1:42', publicGardenTables],
        ['profile:v2:42', publicProfileTables],
        [`profile:v2:${userId.toUpperCase()}`, publicProfileTables],
        [
            `profile:v2:${userId.replace('-433c-', '-733c-')}`,
            publicProfileTables,
        ],
        [
            `profile:v2:${userId.replace('-8e89-', '-ce89-')}`,
            publicProfileTables,
        ],
        [`profile:v1:${userId}`, publicProfileTables],
        [`profile:v3:${userId}`, publicProfileTables],
        [`${profile}:private`, publicProfileTables],
        ['users:public-leaderboard:v2', publicProfileTables],
        [`${leaderboard}:viewer`, publicProfileTables],
        [
            profile,
            publicProfileTables.filter((table) => table !== 'garden_previews'),
        ],
        [
            leaderboard,
            publicProfileTables.filter(
                (table) => table !== 'account_achievements',
            ),
        ],
        [profile, [...publicProfileTables, 'garden_likes']],
        [leaderboard, [...publicProfileTables, 'garden_likes']],
    ];
    const load = (
        value: string,
        [name, tables]: Projection = [key, publicCatalogTables],
        ttl?: number,
    ) => publicReadCached(name, async () => value, tables, ttl);
    const all = [...shared, ...isolated];
    for (const [i, projection] of all.entries()) {
        const value = `original-${i}`;
        assert.equal(await load(value, projection), value, projection[0]);
        assert.equal(await load('miss', projection), value, projection[0]);
    }

    process.env.VERCEL_DEPLOYMENT_ID = 'deploy-b';
    for (const projection of isolated) {
        assert.equal(
            await load('redeployed', projection),
            'redeployed',
            projection[0],
        );
    }
    process.env.VERCEL_GIT_COMMIT_SHA = 'commit-b';
    for (const [i, projection] of shared.entries()) {
        assert.equal(
            await load('miss', projection),
            `original-${i}`,
            projection[0],
        );
    }
    const original = 'original-0';
    assert.equal(
        await load('miss', [
            key,
            [...publicCatalogTables.toReversed(), 'entities'],
        ]),
        original,
    );
    assert.equal(await load('shorter', undefined, 60), 'shorter');

    process.env.VERCEL_ENV = 'preview';
    assert.equal(await load('preview'), 'preview');
    process.env.VERCEL_GIT_COMMIT_SHA = 'commit-c';
    assert.equal(await load('next-preview'), 'next-preview');
    delete process.env.VERCEL_ENV;
    assert.equal(await load('local'), 'local');
    process.env.VERCEL_ENV = 'production';
    process.env.POSTGRES_URL = 'postgres://fixture.example.test/other';
    assert.equal(await load('other-database'), 'other-database');
    process.env.POSTGRES_URL = 'postgres://other.example.test/catalog';
    assert.equal(await load('other-host'), 'other-host');
    process.env.POSTGRES_URL = 'postgres://fixture.example.test/catalog';
    assert.equal(
        await load('direct'),
        original,
        'direct and pooled URLs share one database',
    );

    delete process.env.VERCEL_DEPLOYMENT_ID;
    delete process.env.VERCEL_GIT_COMMIT_SHA;
    assert.equal(await load('unidentified'), 'unidentified');
    process.env.VERCEL = '1';
    assert.equal(
        await load('static'),
        original,
        'static production build without Git metadata',
    );

    const [control, payload] = probes.mock.calls[0].arguments[1];
    assert.match(control, /^public-read:v2:\{[a-f0-9]{64}\}$/u);
    assert.ok(payload.startsWith(`${control}:payload:v1:`));
    // A rollback must miss even when the other format's value could decode.
    const future = payload.replace(':payload:v1:', ':payload:v2:');
    payloads.set(future, payloads.get(payload));
    payloads.delete(payload);
    assert.equal(await load('rollback'), 'rollback');
    assert.equal(await load('miss'), 'rollback');
    assert.ok(payloads.has(future));

    payloads.set(payload, {
        __grediceCacheEnvelope: 'future',
        value: 'unsafe',
    });
    assert.equal(await load('repaired'), 'repaired');
    assert.equal(await load('miss'), 'repaired');
});
