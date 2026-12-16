import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    cmsPages,
    getPublishedCmsNewsPageOfResults,
    listPublishedCmsPages,
    getPublishedCmsPageBySlug as published,
    redisFailFastClient,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { createTestDb } from './testDb';

test('only canonical bounded CMS detail keys share the reviewed dependency set', () => {
    const deps = publicReadDependencies(['cms_pages']);
    const prefix = 'cms:published-page:v1:';
    for (const slug of ['biljni-susjedi', 'vodici/guide-v2', 'a'.repeat(200)]) {
        assert.ok(isSharedPublicProjection(prefix + slug, deps));
    }
    for (const slug of [
        '',
        'a'.repeat(201),
        '/path',
        'a//b',
        'a-/b',
        'A',
        'a?draft=1',
        '../a',
    ]) {
        assert.equal(isSharedPublicProjection(prefix + slug, deps), false);
    }
    assert.equal(isSharedPublicProjection('cms:published:guide', deps), false);
    assert.equal(
        isSharedPublicProjection('cms:published-page:v2:guide', deps),
        false,
    );
    assert.equal(
        isSharedPublicProjection(
            `${prefix}guide`,
            publicReadDependencies(['cms_pages', 'users']),
        ),
        false,
    );
});

test('CMS and OG reads reuse only due public pages across deployments', async (t) => {
    const original = process.env;
    t.after(() => {
        process.env = original;
    });
    process.env = {
        ...original,
        GREDICE_TEST_PUBLIC_CACHE: '1',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'a',
    };
    // Exercise the real key, codec, query and write fence with local witnesses.
    // publicReadCache.node.spec.ts separately runs the Lua scripts in Redis.
    const payloads = new Map<string, string[]>();
    const ttls: number[] = [];
    let offline = '';
    for (const store of ['gredice', 'plants'] as const) {
        const prefix = store.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'fixture';
        const client = redisFailFastClient(store, { timeoutMs: 2000 });
        assert.ok(client);
        let version = 'epoch/-';
        t.mock.method(
            client,
            'eval',
            async (_script: string, [, key]: string[], args: string[]) => {
                if (offline === store) throw new Error('Unavailable');
                if (args.length === 2) {
                    version = `epoch/${args[1]}`;
                    return ['epoch'];
                }
                if (args.length === 5) {
                    ttls.push(Number(args[4]));
                    payloads.set(key, args.slice(1, 4));
                    return 1;
                }
                const hit = payloads.get(key);
                return hit?.[0] === version ? hit : [version];
            },
        );
    }

    const db = createTestDb();
    const suffix = randomUUID();
    const slug = `novosti/sto-je-novo/${suffix}`;
    const [row] = await db
        .insert(cmsPages)
        .values({
            slug,
            title: 'Guide',
            contentKind: 'changelog',
            tags: [suffix],
            content: '[]',
            metaImageUrl: '/guide.png',
            publishedAt: new Date(Date.now() + 60_000),
        })
        .returning({ id: cmsPages.id });
    const update = (values: Partial<typeof cmsPages.$inferInsert>) =>
        db.update(cmsPages).set(values).where(eq(cmsPages.id, row.id));
    assert.equal(await published(slug), null);
    await update({ state: 'published' });
    assert.equal(await published(slug), null);
    assert.equal(payloads.size, 1, 'only the index before publication');
    const directory = () => listPublishedCmsPages({ limit: 1 });
    const changelog = () =>
        getPublishedCmsNewsPageOfResults({
            limit: 1,
            contentKind: 'changelog',
            tag: suffix,
        });
    assert.notEqual((await directory())[0]?.id, row.id);
    assert.deepEqual((await changelog()).items, []);
    const listFills = ttls.length;
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61_000 });
    const cold = await published(slug);
    assert.ok(cold);
    assert.equal(cold.content, '[]');
    assert.equal(cold.metaImageUrl, '/guide.png');
    assert.ok(!('isDeleted' in cold || 'createdAt' in cold));
    assert.equal((await directory())[0]?.id, row.id);
    assert.equal((await changelog()).items[0]?.id, row.id);
    assert.equal(ttls.length, listFills + 3);
    const queries = t.mock.method(db._.session, 'prepareQuery');
    assert.equal((await directory())[0]?.id, row.id);
    assert.equal((await changelog()).items[0]?.id, row.id);
    assert.equal(
        queries.mock.callCount(),
        0,
        'lists stay warm after publication',
    );
    assert.ok(ttls.every((ttl) => ttl === 86400));
    process.env.VERCEL_DEPLOYMENT_ID = 'b';
    assert.deepEqual(
        await published(` /Novosti//Što je novo/${suffix}/ `),
        cold,
    );
    assert.equal(await published(`${slug}/missing`), null);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(
        ttls.length,
        listFills + 3,
        'no expiry extension or negative fill',
    );
    for (offline of ['gredice', 'plants']) {
        queries.mock.resetCalls();
        assert.deepEqual(await published(slug), cold);
        assert.equal(queries.mock.callCount(), 1);
    }
    offline = '';
    process.env.VERCEL_ENV = 'preview';
    queries.mock.resetCalls();
    assert.deepEqual(await published(slug), cold);
    assert.ok(queries.mock.callCount() > 0);
    process.env.VERCEL_ENV = 'production';
    await update({ title: 'Edited', metaImageUrl: '/edited.png' });
    assert.equal((await published(slug))?.metaImageUrl, '/edited.png');
    assert.equal((await changelog()).items[0]?.title, 'Edited');
    await update({ state: 'draft' });
    assert.deepEqual((await changelog()).items, []);
    assert.equal(await published(slug), null);
    await update({ state: 'published', publishedAt: null });
    assert.equal(await published(slug), null);
});
