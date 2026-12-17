import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    getPublishedCmsNewsPageBySlug as article,
    getPublishedCmsNewsSourcePages as cards,
    cmsPages,
} from '@gredice/storage';
import { eq, like } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
import { preparePublicCache } from './helpers/publicCache';

test('News rehydrates cold production archives and OG articles only under current CMS witnesses', async (t) => {
    const original = process.env;
    process.env = {
        ...original,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'a',
        NEWS_AZURE_TENANT_ID: randomUUID(),
        NEWS_AZURE_CLIENT_ID: randomUUID(),
        VERCEL_OIDC_TOKEN: 'test-news',
    };
    t.after(() => {
        process.env = original;
    });
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    // Keep other specs' scheduled rows in the past.
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2100, 0, 1) });
    const objects = new Map<string, { headers: Headers; body: string }>();
    let offline = false;
    let onArticle: ((method: string) => Promise<void>) | undefined;
    const requests: string[] = [];
    const fetches = t.mock.method(
        globalThis,
        'fetch',
        async (url: string, options: RequestInit) => {
            assert.equal(options.cache, 'no-store');
            assert.equal(options.redirect, 'error');
            assert.ok(options.signal);
            if (
                url ===
                `https://login.microsoftonline.com/${process.env.NEWS_AZURE_TENANT_ID}/oauth2/v2.0/token`
            ) {
                assert.equal(
                    new URLSearchParams(String(options.body)).get(
                        'client_assertion',
                    ),
                    'test-news',
                );
                return Response.json({
                    access_token: 'test-access',
                    expires_in: 3600,
                });
            }
            assert.match(
                url,
                /^https:\/\/grediceprices\.blob\.core\.windows\.net\/published-news\/v1\/\d+\/(article|archive)\/[a-f0-9]{64}\.json$/u,
            );
            const headers = new Headers(options.headers);
            assert.equal(headers.get('authorization'), 'Bearer test-access');
            const kind = url.includes('/article/') ? 'article' : 'archive';
            const method = options.method ?? 'GET';
            requests.push(`${method} ${kind}`);
            if (offline) return new Response(null, { status: 503 });
            const prior = objects.get(url);
            if (kind === 'article') await onArticle?.(method);
            if (method === 'PUT') {
                assert.equal(headers.get('if-none-match'), '*');
                assert.equal(headers.get('x-ms-blob-type'), 'BlockBlob');
                if (prior) return new Response(null, { status: 412 });
                const body = String(options.body);
                headers.set('content-length', String(Buffer.byteLength(body)));
                objects.set(url, { headers, body });
                return new Response(null, { status: 201 });
            }
            return prior
                ? new Response(prior.body, { headers: prior.headers })
                : new Response(null, { status: 404 });
        },
    );
    const suffix = randomUUID();
    const slug = `novosti/${suffix}`;
    const changelog = `novosti/sto-je-novo/${suffix}`;
    const row = {
        slug,
        contentKind: 'blog',
        title: 'Vrt čili',
        state: 'published',
        publishedAt: new Date(Date.now() - 86400000),
        updatedAt: new Date(Date.now() - 1000),
        content: '[{"component":"Heading1","header":"Original"}]',
        category: 'Vrt',
        tags: ['Čili'],
        metaImageUrl: 'https://cdn.gredice.com/test.webp',
        metaImagePoiX: 85,
        metaImagePoiY: 23,
        metaDescription: 'Opis',
        metaTitle: 'Naslov',
        seoImageUrl: '/seo.webp',
        canonicalPath: '/release',
        noIndex: true,
    };
    const [post] = await db
        .insert(cmsPages)
        .values([
            row,
            { ...row, slug: changelog, contentKind: 'changelog' },
            {
                ...row,
                slug: `${slug}-draft`,
                state: 'draft',
                title: 'private draft',
            },
            {
                ...row,
                slug: `${slug}-deleted`,
                isDeleted: true,
                title: 'private deleted',
            },
            {
                ...row,
                slug: `${slug}-other`,
                contentKind: 'page',
                title: 'private other',
            },
        ])
        .returning({ id: cmsPages.id });
    t.after(async () => {
        await db.delete(cmsPages).where(like(cmsPages.slug, `%${suffix}%`));
    });
    const update = (values: Partial<typeof cmsPages.$inferInsert>) =>
        db.update(cmsPages).set(values).where(eq(cmsPages.id, post.id));
    const queries = t.mock.method(db._.session, 'prepareQuery');
    function expire() {
        const payloads: string[] = main.run('KEYS', '*:payload:*');
        for (const key of payloads) main.run('PEXPIRE', key, '0');
        assert.equal(
            main.run('DBSIZE'),
            1,
            'only the Redis control hash remains',
        );
        queries.mock.resetCalls();
        requests.length = 0;
    }
    const first = await article(slug);
    assert.ok(first);
    const second = await article(changelog);
    assert.ok(second);
    const archive = await cards();
    assert.equal(objects.size, 3);
    assert.equal(queries.mock.callCount(), 3);
    assert.equal(first.metaImagePoiY, 23);
    assert.deepEqual(second.tags, ['Čili']);
    assert.ok(!('articleVersion' in first));
    assert.ok(!('articleVersion' in archive[0]));
    for (const { body } of objects.values()) {
        assert.doesNotMatch(
            body,
            /private (draft|deleted|other)|"state"|"isDeleted"|"createdAt"/u,
        );
    }

    expire();
    process.env.VERCEL_DEPLOYMENT_ID = 'b';
    process.env.VERCEL_GIT_COMMIT_SHA = 'commit-b';
    assert.deepEqual(await article(slug), first);
    assert.deepEqual(await cards(), archive);
    assert.deepEqual(await article(changelog), second);
    assert.equal(
        queries.mock.callCount(),
        0,
        'all Redis payloads expired across builds',
    );
    assert.deepEqual(requests, ['GET archive', 'GET article', 'GET article']);
    assert.deepEqual(await article(slug), first);
    for (const tail of ['missing', 'draft', 'other', 'deleted']) {
        assert.equal(await article(`${slug}-${tail}`), undefined);
    }
    assert.equal(requests.length, 3);
    assert.equal(queries.mock.callCount(), 0);
    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await article(slug), first);
        assert.equal(queries.mock.callCount(), 1);
        store.unavailable = false;
    }
    const fence = publicWriteFence();
    await fence.before(['cms_pages']);
    assert.deepEqual(await article(slug), first);
    assert.equal(requests.length, 3);
    await fence.finish();

    // A changed CMS revision requires a new index. Unchanged articles remain reusable.
    expire();
    assert.deepEqual(await article(slug), first);
    assert.equal(queries.mock.callCount(), 1);
    assert.deepEqual(requests, ['GET archive', 'PUT archive', 'GET article']);
    await update({ content: 'edited', updatedAt: row.updatedAt });
    assert.equal((await article(slug))?.content, 'edited');
    assert.equal(requests.at(-1), 'PUT article');
    const renamed = `${slug}-new`;
    await update({ slug: renamed });
    assert.equal(await article(slug), undefined);
    assert.equal((await article(renamed))?.content, 'edited');

    expire();
    onArticle = async (method) => {
        if (method === 'GET') await update({ state: 'draft' });
    };
    assert.equal(await article(renamed), undefined, 'unpublish during GET');
    onArticle = undefined;
    assert.equal(await article(renamed), undefined);
    await update({ state: 'published', title: 'changed again' });
    onArticle = async (method) => {
        if (method === 'PUT') await update({ isDeleted: true });
    };
    assert.equal(await article(renamed), undefined, 'delete during PUT');
    onArticle = undefined;
    assert.equal(await article(renamed), undefined);
    await update({
        isDeleted: false,
        title: 'future release',
        publishedAt: new Date(Date.now() + 60_000),
    });
    assert.equal(await article(renamed), undefined);
    assert.ok(!(await cards()).some((item) => item.slug === renamed));
    for (const { body } of objects.values())
        assert.ok(!body.includes('future release'));
    t.mock.timers.tick(60_001);
    assert.equal((await article(renamed))?.title, 'future release');
    assert.ok((await cards()).some((item) => item.slug === renamed));

    expire();
    offline = true;
    assert.deepEqual(await article(changelog), second);
    assert.equal(queries.mock.callCount(), 2);
    assert.deepEqual(requests, ['GET archive'], 'one attempt per outage');
    offline = false;
    expire();
    assert.deepEqual(await article(changelog), second);
    const saved = [...objects.values()].find(
        ({ body }) => JSON.parse(body).slug === changelog,
    );
    assert.ok(saved);
    saved.body = saved.body.replace('Original', 'Tampered');
    expire();
    assert.deepEqual(await article(changelog), second);
    assert.equal(queries.mock.callCount(), 1, 'integrity failure');
    saved.headers.set('content-length', String(2 * 1024 * 1024 + 1));
    expire();
    assert.deepEqual(await article(changelog), second);
    assert.equal(queries.mock.callCount(), 1, 'oversize rejected');
    t.mock.timers.tick(28 * 86_400_000);
    expire();
    assert.deepEqual(await article(changelog), second);
    assert.equal(queries.mock.callCount(), 2, 'new generation');
    assert.deepEqual(requests, [
        'GET archive',
        'PUT archive',
        'GET article',
        'PUT article',
    ]);
    expire();
    await update({ title: 'Writable even without Azure' });
    onArticle = async (method) => {
        if (method === 'PUT') throw new Error('test create blocked');
    };
    assert.equal(
        (await article(renamed))?.title,
        'Writable even without Azure',
    );
    assert.equal(requests.at(-1), 'PUT article');
    onArticle = undefined;
    expire();
    const concurrent = await Promise.all([article(renamed), article(renamed)]);
    assert.equal(concurrent[0]?.title, 'Writable even without Azure');
    assert.deepEqual(concurrent[0], concurrent[1]);
    expire();
    assert.deepEqual(await article(renamed), concurrent[0]);
    assert.equal(queries.mock.callCount(), 0);

    expire();
    process.env.VERCEL_ENV = 'preview';
    fetches.mock.resetCalls();
    assert.deepEqual(await article(changelog), second);
    assert.equal(fetches.mock.callCount(), 0);
});
