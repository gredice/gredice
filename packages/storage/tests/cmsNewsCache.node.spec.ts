import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    getPublishedCmsNewsPageBySlug as article,
    getPublishedCmsNewsSourcePages as cards,
    cmsPages,
    redisFailFastClient,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

// Run the real read and write scripts against two private sockets. Neither
// Upstash nor a change to the database's cache activation setting is needed.
async function installNewsWitness(t: TestContext, name: 'plants' | 'gredice') {
    const dir = await mkdtemp(join(tmpdir(), 'news-'));
    const socket = join(dir, 'r.sock');
    const redis = spawn(
        'redis-server',
        [
            '--port',
            '0',
            '--unixsocket',
            socket,
            '--save',
            '',
            '--appendonly',
            'no',
        ],
        { stdio: 'ignore' },
    );
    t.after(async () => {
        redis.kill();
        await rm(dir, { recursive: true, force: true });
    });
    const run = (...args: string[]) =>
        JSON.parse(
            execFileSync('redis-cli', ['--json', '-s', socket, ...args], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
            }),
        );
    for (let attempt = 0; ; attempt++) {
        try {
            run('PING');
            break;
        } catch {
            assert.ok(attempt < 100);
            await setTimeout(10);
        }
    }
    const prefix = name.toUpperCase();
    process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
    process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'local-test';
    const client = redisFailFastClient(name, { timeoutMs: 2000 });
    assert.ok(client);
    const state = { unavailable: false, fills: 0 };
    t.mock.method(
        client,
        'eval',
        async (script: string, keys: string[], args: string[]) => {
            if (state.unavailable) throw new Error('test witness unavailable');
            assert.equal(args[0], '["cms_pages"]');
            if (args.length === 5) {
                state.fills++;
                assert.equal(Number(args[4]), 86_400);
            }
            run('HSETNX', keys[0], 'epoch', 'test-epoch');
            return run(
                'EVAL',
                script,
                String(keys.length),
                ...keys,
                ...args.map(String),
            );
        },
    );
    return state;
}

test('published News shares only current public projections across builds', async (t) => {
    if (
        ['redis-server', 'redis-cli'].some(
            (bin) => spawnSync(bin, ['--version']).status !== 0,
        )
    ) {
        t.skip('Requires disposable local Redis witnesses');
        return;
    }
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
    const [main, witness] = await Promise.all([
        installNewsWitness(t, 'gredice'),
        installNewsWitness(t, 'plants'),
    ]);
    const db = createTestDb();
    const slug = `novosti/sto-je-novo/${randomUUID()}`;
    const row = {
        title: 'Release',
        slug,
        contentKind: 'changelog',
        publishedAt: new Date(Date.now() - 1000),
        content: '[{"component":"Heading1","header":"Release"}]',
        metaDescription: 'Release notes',
        metaTitle: 'Release title',
        canonicalPath: '/release',
        noIndex: true,
    };
    const [draft] = await db
        .insert(cmsPages)
        .values(row)
        .returning({ id: cmsPages.id });
    const update = (values: Partial<typeof cmsPages.$inferInsert>) =>
        db.update(cmsPages).set(values).where(eq(cmsPages.id, draft.id));
    const prepares = t.mock.method(db._.session, 'prepareQuery');
    assert.equal(await article(slug), undefined);
    assert.ok(!(await cards()).some((item) => item.slug === slug));
    const initialFills = main.fills;
    assert.equal(initialFills, 2, 'only a slug index and a card list');
    prepares.mock.resetCalls();
    for (const invalid of [
        'novosti/sto-je-novo',
        'novosti/../admin',
        'novosti/a/b',
        'novosti/a?preview',
        'novosti/-a',
        'novosti/UPPER',
    ]) {
        assert.equal(await article(invalid), undefined);
    }
    for (let i = 0; i < 10; i++) {
        assert.equal(await article(`novosti/missing-${i}`), undefined);
    }
    assert.equal(prepares.mock.callCount(), 0);
    assert.equal(main.fills, initialFills);

    await update({
        state: 'published',
        publishedAt: new Date(Date.now() + 86_400_000),
    });
    assert.equal(await article(slug), undefined);
    assert.ok(!(await cards()).some((item) => item.slug === slug));
    // No write fence fires when the clock crosses a publication date.
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 86_401_000 });
    assert.equal((await article(slug))?.id, draft.id);
    assert.ok((await cards()).some((item) => item.slug === slug));
    t.mock.timers.reset();

    await update({ publishedAt: row.publishedAt });
    prepares.mock.resetCalls();
    const cold = await article(slug);
    assert.ok(cold);
    assert.equal(cold.content, row.content);
    assert.equal(cold.canonicalPath, row.canonicalPath);
    assert.equal(cold.noIndex, true);
    for (const key of ['state', 'isDeleted', 'createdAt'])
        assert.ok(!(key in cold));
    const list = await cards();
    assert.equal(list.find((item) => item.slug === slug)?.content, null);
    assert.equal(prepares.mock.callCount(), 3, 'cold index, article and list');

    process.env.VERCEL_DEPLOYMENT_ID = 'b';
    prepares.mock.resetCalls();
    assert.deepEqual(await article(slug), cold);
    assert.deepEqual(await cards(), list);
    assert.equal(prepares.mock.callCount(), 0, 'warm across production builds');
    assert.equal(witness.fills, 0);
    for (const store of [main, witness]) {
        store.unavailable = true;
        prepares.mock.resetCalls();
        assert.deepEqual(await article(slug), cold);
        assert.equal(prepares.mock.callCount(), 1);
        store.unavailable = false;
    }
    process.env.VERCEL_ENV = 'preview';
    prepares.mock.resetCalls();
    assert.deepEqual(await article(slug), cold);
    assert.ok(prepares.mock.callCount() > 0);
    process.env.VERCEL_ENV = 'production';

    await update({ title: 'Edited' });
    assert.equal((await article(slug))?.title, 'Edited');
    assert.equal(
        (await cards()).find((item) => item.slug === slug)?.title,
        'Edited',
    );
    const renamed = `novosti/${randomUUID()}`;
    await update({ slug: renamed, contentKind: 'blog' });
    assert.equal(await article(slug), undefined);
    assert.equal((await article(renamed))?.title, 'Edited');
    await update({ state: 'draft' });
    assert.equal(await article(renamed), undefined);
    assert.ok(!(await cards()).some((item) => item.slug === renamed));
    await update({ state: 'published' });
    assert.ok(await article(renamed));
    const oversized = `novosti/${'x'.repeat(193)}`;
    await update({ slug: oversized });
    const beforeLongRead = main.fills;
    assert.equal((await article(oversized))?.title, 'Edited');
    assert.equal(main.fills, beforeLongRead);
    await update({ slug: renamed });
    assert.ok(await article(renamed));
    await update({ isDeleted: true });
    assert.equal(await article(renamed), undefined);
    assert.ok(!(await cards()).some((item) => item.slug === renamed));
});
