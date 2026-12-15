import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import {
    attributeDefinitions,
    communityEditRequestChanges,
    communityEditRequests,
    entities,
    getCommunityEntityContributors as read,
    users,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { redisFailFastClient } from '../src/cache/redisCache';
import { createTestDb } from './testDb';

// Keep the real cache codec, publicReadCached and Drizzle write fences. Only
// fake the two Redis transports so this also runs without a Redis installation.
function enableCache(t: TestContext) {
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    t.after(() => {
        delete process.env.GREDICE_TEST_PUBLIC_CACHE;
    });
    const payloads = new Map<string, string[]>();
    const state = {
        unavailable: false,
        beforeFill: async () => {},
        afterProbe: async () => {},
    };
    for (const store of ['gredice', 'plants'] as const) {
        const prefix = store.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'test';
        const client = redisFailFastClient(store, { timeoutMs: 2000 });
        assert.ok(client);
        const versions = new Map<string, string>();
        t.mock.method(
            client,
            'eval',
            async (script: string, keys: string[], args: string[]) => {
                if (state.unavailable && store === 'plants')
                    throw new Error('Unavailable');
                const tables: string[] = JSON.parse(args[0]);
                if (args.length === 2 || args.length === 3) {
                    if (script.includes('HSETNX')) {
                        for (const table of tables)
                            versions.set(table, args[1]);
                    }
                    return ['test'];
                }
                const version = () =>
                    [
                        'test',
                        ...tables.map((table) => versions.get(table) ?? '-'),
                    ].join('/');
                const key = keys[1];
                if (args.length === 5) {
                    await state.beforeFill();
                    if (version() === args[1])
                        payloads.set(key, args.slice(1, 4));
                    return 1;
                }
                const cached = payloads.get(key);
                const result = cached?.[0] === version() ? cached : [version()];
                if (store === 'gredice') await state.afterProbe();
                return result;
            },
        );
    }
    return { state, payloads };
}

const empty = { contributors: [], sections: {}, lastAppliedAt: null };

test('a single contributor fill serves distinct pages, tracks writes and recovers from failures', async (t) => {
    const { state, payloads } = enableCache(t);
    const db = createTestDb();
    const editor = randomUUID();
    await db.insert(users).values({
        id: editor,
        userName: 'private@example.test',
        displayName: 'private@example.test',
        role: 'user',
    });
    // Use a separate range from the other specs in the shared test database.
    const a = 2 ** 30;
    const b = a + 1;
    const c = a + 2;
    const d = a + 1023;
    const ids = [a, b, c, d];
    await db
        .insert(entities)
        .values(ids.map((id) => ({ id, entityTypeName: 'plant' })));
    const edit = {
        entityTypeName: 'plant',
        submitterUserId: editor,
        submitterEmail: 'private@example.test',
        reviewerNote: 'internal',
        publicPath: '/biljke/test',
        sectionKey: 'growth',
        status: 'applied',
        createdAt: new Date('2026-01-01T10:00:00Z'),
    };
    const [first, pending] = await db
        .insert(communityEditRequests)
        .values([
            { ...edit, entityId: a },
            { ...edit, entityId: b, status: 'pending' },
            { ...edit, entityId: d, sectionKey: 'sowing' },
        ])
        .returning({ id: communityEditRequests.id });
    t.after(async () => {
        await db
            .delete(communityEditRequestChanges)
            .where(eq(communityEditRequestChanges.requestId, first.id));
        await db
            .delete(communityEditRequests)
            .where(eq(communityEditRequests.submitterUserId, editor));
        await db.delete(entities).where(inArray(entities.id, ids));
        await db.delete(users).where(eq(users.id, editor));
        await db
            .delete(attributeDefinitions)
            .where(eq(attributeDefinitions.name, editor));
    });
    const queries = t.mock.method(db._.session, 'prepareQuery');
    // Hold one Redis miss until the other requests have finished filling
    // the range. A slow probe must not start a second SQL query.
    const lateProbe = Promise.withResolvers<void>();
    let probes = 0;
    state.afterProbe = async () => {
        if (++probes === 2) await lateProbe.promise;
    };
    const cold = read(a);
    const delayed = read(b);
    const [one, three] = await Promise.all([cold, read(c)]);
    lateProbe.resolve();
    const two = await delayed;
    assert.equal(one.contributors[0].userId, editor);
    assert.equal(one.contributors[0].displayName, null);
    assert.deepEqual(two, empty);
    assert.deepEqual(three, empty);
    assert.equal(queries.mock.callCount(), 1);
    assert.equal(payloads.size, 1);
    assert.doesNotMatch(
        JSON.stringify([...payloads.values()]),
        /private@example|internal/,
    );
    queries.mock.resetCalls();
    assert.deepEqual((await read(d)).sections.sowing, one.contributors);
    assert.deepEqual(await read(a), one);
    assert.deepEqual(await read(b), empty);
    assert.deepEqual(await read(c), empty);
    assert.equal(
        queries.mock.callCount(),
        0,
        'warm pages, including known empty pages, must not query PostgreSQL',
    );

    await db
        .update(communityEditRequests)
        .set({ status: 'applied' })
        .where(eq(communityEditRequests.id, pending.id));
    assert.deepEqual(await read(b), one);
    const [attribute] = await db
        .insert(attributeDefinitions)
        .values({
            category: 'info',
            name: editor,
            label: 'Test',
            entityTypeName: 'plant',
            dataType: 'text',
        })
        .returning({ id: attributeDefinitions.id });
    await db.insert(communityEditRequestChanges).values({
        requestId: first.id,
        fieldKey: 'test',
        sectionKey: 'harvest',
        attributeDefinitionId: attribute.id,
        attributePath: 'test',
        dataType: 'text',
        baseValueHash: 'test',
    });
    assert.deepEqual(Object.keys((await read(a)).sections), ['harvest']);
    assert.deepEqual(Object.keys((await read(b)).sections), ['growth']);

    const profile = {
        displayName: 'Ana',
        avatarUrl: 'https://example.test/ana.png',
    };
    await db.update(users).set(profile).where(eq(users.id, editor));
    assert.equal((await read(b)).contributors[0].displayName, 'Ana');
    assert.equal(
        (await read(a)).sections.harvest[0].avatarUrl,
        profile.avatarUrl,
    );

    // Invalidate while a cold result is waiting to be written. A second
    // request must recheck the witnesses before using the first result.
    payloads.clear();
    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    state.beforeFill = async () => {
        started.resolve();
        await resume.promise;
    };
    const initial = read(a);
    await Promise.race([
        started.promise,
        initial.then(() => assert.fail('Expected a cold fill')),
    ]);
    await db
        .update(users)
        .set({ isTemporary: true })
        .where(eq(users.id, editor));
    const concurrent = read(b);
    resume.resolve();
    assert.equal((await initial).contributors[0].displayName, 'Ana');
    assert.deepEqual(await concurrent, empty);
    assert.deepEqual(await read(a), empty);

    await db
        .update(users)
        .set({ isTemporary: false, avatarUrl: null })
        .where(eq(users.id, editor));
    queries.mock.mockImplementationOnce(() => {
        throw new Error('Read failed');
    });
    await assert.rejects(read(a), /Read failed/);
    assert.equal((await read(b)).contributors[0].avatarUrl, null);
    state.unavailable = true;
    queries.mock.resetCalls();
    assert.equal((await read(a)).contributors[0].userId, editor);
    assert.equal(
        queries.mock.callCount(),
        1,
        'missing witness must force a live read',
    );
    state.unavailable = false;
    queries.mock.resetCalls();
    assert.equal((await read(a)).contributors[0].userId, editor);
    assert.equal(queries.mock.callCount(), 0);

    await db
        .delete(communityEditRequests)
        .where(eq(communityEditRequests.id, pending.id));
    assert.deepEqual(await read(b), empty);
    assert.equal((await read(a)).contributors[0].userId, editor);
});

test('oversized ranges split without truncating edits or confusing neighboring empty pages', async (t) => {
    const { payloads } = enableCache(t);
    const db = createTestDb();
    const editor = randomUUID();
    await db
        .insert(users)
        .values({ id: editor, userName: editor, role: 'user' });
    const pageId = 2 ** 30 + 1024;
    const neighbor = pageId + 32;
    await db.insert(entities).values(
        [pageId, neighbor, neighbor + 1].map((id) => ({
            id,
            entityTypeName: 'plant',
        })),
    );
    t.after(async () => {
        await db
            .delete(communityEditRequests)
            .where(eq(communityEditRequests.submitterUserId, editor));
        await db
            .delete(entities)
            .where(inArray(entities.id, [pageId, neighbor, neighbor + 1]));
        await db.delete(users).where(eq(users.id, editor));
    });
    const edit = {
        entityId: pageId,
        entityTypeName: 'plant',
        submitterUserId: editor,
        publicPath: '/biljke/test',
        status: 'applied',
        sectionKey: 'overview',
    };
    await db
        .insert(communityEditRequests)
        .values(Array.from({ length: 1025 }, () => edit));
    const busy = await read(pageId);
    assert.equal(busy.contributors[0].editCount, 1025);
    assert.equal(busy.sections.overview[0].editCount, 1025);
    assert.deepEqual(await read(neighbor), empty);
    const queries = t.mock.method(db._.session, 'prepareQuery');
    assert.deepEqual(await read(pageId), busy);
    assert.deepEqual(await read(neighbor + 1), empty);
    assert.equal(queries.mock.callCount(), 0);
    // A single large avatar also exceeds the compressed byte limit.
    await db
        .delete(communityEditRequests)
        .where(eq(communityEditRequests.entityId, pageId));
    await db.insert(communityEditRequests).values(edit);
    const avatarUrl = randomBytes(550_000).toString('base64');
    await db.update(users).set({ avatarUrl }).where(eq(users.id, editor));
    assert.equal((await read(pageId)).contributors[0].avatarUrl, avatarUrl);
    assert.ok(
        [...payloads.values()].every(
            (value) => Buffer.byteLength(value[2]) <= 512 * 1024,
        ),
    );
    assert.deepEqual(await read(neighbor), empty);
    queries.mock.resetCalls();
    assert.deepEqual(await read(neighbor + 1), empty);
    assert.equal(queries.mock.callCount(), 0);
});
