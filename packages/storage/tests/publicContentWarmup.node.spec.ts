import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    getPublishedCmsNewsPageBySlug as article,
    getPublishedCmsNewsSourcePages as cards,
    cmsPages,
    getPublishedEntitiesFormattedPage as directory,
    entities,
    entityTypes,
    warmPublicContentCache as warm,
} from '@gredice/storage';
import { eq, inArray, like } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
import { preparePublicCache } from './helpers/publicCache';

test('hourly content warming admits only bounded, published, confirmed misses', async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    let lease = '';
    const claim = t.mock.method(
        main.client,
        'set',
        async (
            key: string,
            value: string,
            options: { nx: boolean; ex: number },
        ) => {
            assert.deepEqual(options, { nx: true, ex: 60 });
            lease = key;
            return main.run('SET', key, value, 'NX', 'EX', String(options.ex));
        },
    );
    // Other specs can leave older published stories in the shared test DB.
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2090, 0, 1) });
    const suffix = randomUUID();
    const row = (i: number) => ({
        slug: `novosti/${i === 1 ? 'sto-je-novo/' : ''}${suffix}-${i}`,
        title: `Article ${i}`,
        contentKind: i === 1 ? 'changelog' : 'blog',
        state: 'published',
        publishedAt: new Date(Date.now() - 1000 * (i + 1)),
    });
    await db
        .insert(cmsPages)
        .values([
            ...Array.from({ length: 5 }, (_, i) => row(i)),
            { ...row(5), state: 'draft', publishedAt: new Date() },
            { ...row(6), isDeleted: true, publishedAt: new Date() },
            { ...row(7), publishedAt: new Date(Date.now() + 3_600_000) },
        ]);
    const types = await db
        .insert(entityTypes)
        .values({ name: 'block', label: 'Block' })
        .returning({ id: entityTypes.id });
    const blocks = await db
        .insert(entities)
        .values([
            { entityTypeName: 'block', state: 'published' },
            { entityTypeName: 'block', state: 'draft' },
            { entityTypeName: 'block', state: 'published', isDeleted: true },
        ])
        .returning({ id: entities.id });
    t.after(async () => {
        await db.delete(cmsPages).where(like(cmsPages.slug, `%${suffix}%`));
        await db.delete(entities).where(
            inArray(
                entities.id,
                blocks.map(({ id }) => id),
            ),
        );
        await db.delete(entityTypes).where(eq(entityTypes.id, types[0].id));
    });

    const queries = t.mock.method(db._.session, 'prepareQuery');
    for (const store of [main, witness]) {
        store.unavailable = true;
        await warm();
        store.unavailable = false;
        store.paused = true;
        await warm();
        store.paused = false;
    }
    const fence = publicWriteFence();
    await fence.before(['cms_pages', 'entities', 'time_slots']);
    await warm();
    await fence.finish();
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(claim.mock.callCount(), 0);

    const clock = t.mock.method(performance, 'now', () => 8_000);
    clock.mock.mockImplementationOnce(() => 0);
    await warm();
    clock.mock.restore();
    assert.equal(queries.mock.callCount(), 0, 'expired budget');

    await Promise.all([warm(), warm()]);
    assert.equal(claim.mock.callCount(), 2);
    assert.equal(
        queries.mock.calls.filter(({ arguments: [q] }) =>
            q.sql.includes('cms_pages'),
        ).length,
        5,
        'list and four articles, no slug scan',
    );
    const extraPayloads =
        Number(
            main.fills.has(
                '["entities","entity_types","events:plant-placements"]',
            ),
        ) + Number(main.fills.has('["pickup_locations","time_slots"]'));
    assert.equal(
        main.run('DBSIZE'),
        9 + extraPayloads,
        'one control, one lease, seven content payloads and bounded maintenance projections',
    );
    queries.mock.resetCalls();
    main.run('DEL', lease);
    await warm();
    assert.equal(claim.mock.callCount(), 2, 'hot runs need no lease');
    for (let i = 0; i < 4; i++)
        assert.equal((await article(row(i).slug))?.title, row(i).title);
    const list = (await cards()).filter(({ slug }) => slug.includes(suffix));
    assert.deepEqual(
        list.map(({ slug }) => slug),
        Array.from({ length: 5 }, (_, i) => row(i).slug),
    );
    const page = await directory('block', { limit: 101 });
    assert.deepEqual(
        page
            .filter((item) => blocks.some((b) => b.id === item.id))
            .map((item) => item.id),
        [blocks[0].id],
    );
    await directory('operation', { limit: 101 });
    assert.equal(
        queries.mock.callCount(),
        0,
        'hot maintenance and foreground reads',
    );

    // Cross the publication time without starting a new UTC calendar day.
    t.mock.timers.tick(3_600_001);
    await warm();
    assert.equal(queries.mock.callCount(), 0, 'no time-based fallback');
    t.mock.timers.reset();
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2090, 0, 1) });

    const lastArticle = main.fills.get('["cms_pages"]');
    assert.ok(lastArticle);
    main.run('DEL', lastArticle);
    await warm();
    assert.equal(queries.mock.callCount(), 1, 'independent article eviction');
    assert.ok(await article(row(3).slug));
    assert.equal(queries.mock.callCount(), 1);
    await article(row(4).slug);
    assert.ok(queries.mock.callCount() > 1, 'fifth article remains cold');

    await db
        .insert(cmsPages)
        .values(Array.from({ length: 513 }, (_, i) => row(i + 8)));
    main.run('DEL', lease);
    queries.mock.resetCalls();
    await warm();
    assert.equal(
        queries.mock.callCount(),
        1,
        'oversized cold list stops before articles',
    );
    assert.equal(
        (await cards()).filter(({ slug }) => slug.includes(suffix)).length,
        518,
        'no partial list fill',
    );
});
