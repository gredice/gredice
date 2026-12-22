import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import { userIdToPublicId } from '@gredice/js/publicId';
import {
    accountAchievements,
    accounts,
    accountUsers,
    attributeDefinitions,
    attributeValues,
    closeStorage,
    communityEditRequests,
    entities,
    gardenPreviews,
    gardens,
    redisFailFastClient,
    storage,
    users,
} from '@gredice/storage';
import { eq, sql } from 'drizzle-orm';
import { ensureFarmId } from '../../../../packages/storage/tests/helpers/testHelpers';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import routes from '../../app/api/_handlers/usersRoutes';
import { createJwt } from '../auth/auth';

// Keep the real handlers, database, write fences, deployment keys and codec.
// The storage integration suite runs the Lua scripts against two Redis servers.
function installCache(t: TestContext) {
    const env = process.env;
    t.after(async () => {
        process.env = env;
        await closeStorage();
    });
    process.env = {
        ...env,
        GREDICE_JWT_SIGN_SECRET: randomBytes(32).toString('base64'),
        GREDICE_TEST_PUBLIC_CACHE: '1',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'deploy-a',
    };
    const payloads = new Map<string, string[]>();
    for (const name of ['gredice', 'plants'] as const) {
        const prefix = name.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'test';
        const client = redisFailFastClient(name, { timeoutMs: 2000 });
        assert.ok(client);
        const versions = new Map<string, string>();
        t.mock.method(
            client,
            'eval',
            async (_script: string, [, key]: string[], args: string[]) => {
                const tables: string[] = JSON.parse(args[0]);
                if (args.length === 2 || args.length === 3) {
                    for (const table of tables) versions.set(table, args[1]);
                    return ['epoch'];
                }
                if (args.length === 5) {
                    payloads.set(key, args.slice(1, 4));
                    return 1;
                }
                const revision = [
                    'epoch',
                    ...tables.map(
                        (table) =>
                            versions.get(
                                table.startsWith('users:') ? 'users' : table,
                            ) ?? '-',
                    ),
                ].join('/');
                const cached = payloads.get(key);
                return cached?.[0] === revision ? cached : [revision];
            },
        );
    }
    return payloads;
}

test('public user routes reuse only public fields across builds and follow visibility and score changes', {
    skip: process.env.TEST_ENV !== '1' || !process.env.POSTGRES_URL,
}, async (t) => {
    // CI runs API tests against its own isolated, migrated loopback database.
    if (
        process.env.GREDICE_CI_NETWORK_ISOLATION !== '1' ||
        process.env.POSTGRES_URL !==
            'postgresql://postgres@127.0.0.1:5432/gredice_ci'
    ) {
        assertDisposableStorageTestDatabase();
    }
    const payloads = installCache(t);
    const db = storage();
    const id = randomUUID();
    const accountId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    const date = new Date('2001-02-03T04:05:06.789Z');
    await db.insert(users).values({
        id,
        userName: `private-${id}@example.test`,
        displayName: 'Ana',
        role: 'user',
        birthdayDay: 3,
        birthdayMonth: 2,
        createdAt: date,
    });
    await db.insert(accountUsers).values({ userId: id, accountId });
    const [garden] = await db
        .insert(gardens)
        .values({
            accountId,
            farmId: await ensureFarmId(),
            name: 'Vrt',
            isPublic: true,
            createdAt: date,
        })
        .returning();
    await db.insert(accountAchievements).values({
        accountId,
        achievementKey: getAchievementDefinitions()[0].key,
        status: 'approved',
        rewardGrantedAt: date,
        metadata: { privateNote: 'private' },
    });
    // Stay outside the seeded CI catalogue and its serial ID sequence.
    const entityId = -randomInt(1, 2 ** 30);
    await db.insert(entities).values({ id: entityId, entityTypeName: 'plant' });
    await db.insert(communityEditRequests).values({
        submitterUserId: id,
        entityId,
        entityTypeName: 'plant',
        publicPath: '/biljke/test',
        status: 'applied',
        appliedAt: date,
        reviewerNote: 'private',
    });

    const path = `/public/${userIdToPublicId(id)}/profile`;
    const profile = (init?: RequestInit) =>
        routes.getPublicByPublicIdProfile.request(path, init);
    const leaders = (init?: RequestInit) =>
        routes.getPublicLeaderboard.request('/public/leaderboard', init);
    const read = async (init?: RequestInit) => {
        const [profileResponse, leaderboardResponse] = await Promise.all([
            profile(init),
            leaders(init),
        ]);
        for (const response of [profileResponse, leaderboardResponse]) {
            assert.equal(response.status, 200);
            assert.equal(response.headers.get('cache-control'), 'no-store');
        }
        return {
            profile: await profileResponse.json(),
            leaderboard: await leaderboardResponse.json(),
        };
    };
    const isFixtureUser = (user: { id: string }) => user.id === id;
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const cold = await read();
    assert.ok(queries.mock.callCount() > 0);
    assert.equal(cold.profile.user.createdAt, date.toISOString());
    assert.equal(cold.profile.gardens[0].createdAt, date.toISOString());
    assert.equal(
        cold.profile.achievements[0].rewardGrantedAt,
        date.toISOString(),
    );
    assert.equal(
        cold.profile.contributions.pages[0].appliedAt,
        date.toISOString(),
    );
    assert.ok(cold.leaderboard.items.some(isFixtureUser));
    assert.ok(cold.leaderboard.editors.some(isFixtureUser));
    assert.equal(payloads.size, 3);
    assert.doesNotMatch(
        JSON.stringify([...payloads.values()]),
        /private|birthday|accountId|userName|reviewerNote|metadata/,
    );

    process.env.VERCEL_DEPLOYMENT_ID = 'deploy-b';
    queries.mock.resetCalls();
    // WWW's public server requests opt out of HTTP caching. An unrelated
    // browser cookie must not make these viewer-independent responses private.
    assert.deepEqual(
        await read({ cache: 'no-store', credentials: 'same-origin' }),
        cold,
    );
    assert.deepEqual(await read({ headers: { Cookie: 'locale=hr' } }), cold);
    assert.equal(queries.mock.callCount(), 0);

    const token = await createJwt(id, '1h');
    const current = await routes.getCurrent.request('/current', {
        headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(current.status, 200);
    assert.equal((await current.json()).userName, `private-${id}@example.test`);
    assert.ok(queries.mock.callCount() > 0);
    assert.equal(payloads.size, 3);
    assert.deepEqual(
        await read({ headers: { Authorization: `Bearer ${token}` } }),
        cold,
    );
    assert.deepEqual(await read(), cold);

    const readProfile = async (source: 'hit' | 'origin') => {
        queries.mock.resetCalls();
        const response = await profile();
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(
            response.headers.get('server-timing'),
            `public-cache;desc="${source}"`,
        );
        assert.equal(queries.mock.callCount() === 0, source === 'hit');
        return response.json();
    };
    for (const table of [
        'community_edit_request_changes',
        'entity_search_documents',
        'entity_type_categories',
        'attribute_definition_categories',
    ]) {
        await db.execute(sql`delete from ${sql.identifier(table)} where false`);
    }
    assert.deepEqual(await readProfile('hit'), cold.profile);

    const [definition] = await db
        .insert(attributeDefinitions)
        .values({
            id: entityId,
            entityTypeName: 'plant',
            category: 'information',
            name: 'label',
            label: 'Label',
            dataType: 'string',
        })
        .returning();
    await db.insert(attributeValues).values({
        id: entityId,
        entityId,
        entityTypeName: 'plant',
        attributeDefinitionId: definition.id,
        value: 'Rajčica',
    });
    const checkTitle = async (title: string) => {
        const updated = await readProfile('origin');
        assert.equal(
            queries.mock.callCount(),
            3,
            'only getEntityDisplayLabels reads Postgres',
        );
        assert.deepEqual(updated.contributions.pages, [
            {
                title,
                context: null,
                publicPath: '/biljke/test',
                appliedAt: date.toISOString(),
            },
        ]);
        assert.deepEqual(await readProfile('hit'), updated);
    };
    await checkTitle('Rajčica');
    await db
        .update(attributeValues)
        .set({ value: 'Paprika' })
        .where(eq(attributeValues.entityId, entityId));
    await checkTitle('Paprika');
    await db
        .update(attributeDefinitions)
        .set({ category: 'other' })
        .where(eq(attributeDefinitions.id, definition.id));
    await checkTitle(cold.profile.contributions.pages[0].title);

    await db.insert(gardenPreviews).values({
        gardenId: garden.id,
        phase: 'day',
        captureRequestId: randomUUID(),
        imageUrl: '/preview.webp',
        pathname: randomUUID(),
        contentType: 'image/webp',
        byteSize: 1,
        width: 1,
        height: 1,
        sourceRevision: '1',
        rendererVersion: '1',
        captureRequestedAt: date,
        capturedAt: date,
    });
    assert.equal(
        (await readProfile('origin')).gardens[0].dayPreviewImageUrl,
        '/preview.webp',
    );
    await db
        .delete(gardenPreviews)
        .where(eq(gardenPreviews.gardenId, garden.id));
    assert.deepEqual(await readProfile('origin'), cold.profile);

    const publicGardens = async () => {
        const response = await profile();
        assert.equal(response.status, 200);
        return (await response.json()).gardens;
    };
    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, garden.id));
    assert.deepEqual(await publicGardens(), []);
    await db
        .update(gardens)
        .set({ isPublic: true })
        .where(eq(gardens.id, garden.id));
    assert.deepEqual(await publicGardens(), cold.profile.gardens);
    await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(eq(gardens.id, garden.id));
    assert.deepEqual(await publicGardens(), []);

    queries.mock.resetCalls();
    const warmLeaders = await leaders();
    assert.deepEqual(await warmLeaders.json(), cold.leaderboard);
    assert.equal(
        queries.mock.callCount(),
        0,
        'catalogue, edit detail, garden and preview changes keep rankings warm',
    );
    await db.update(users).set({ displayName: 'Maja' }).where(eq(users.id, id));
    const renamed = await read();
    assert.equal(renamed.profile.user.displayName, 'Maja');
    assert.equal(
        renamed.leaderboard.editors.find(isFixtureUser).displayName,
        'Maja',
    );
    await db
        .update(accountAchievements)
        .set({ status: 'denied' })
        .where(eq(accountAchievements.accountId, accountId));
    const denied = await read();
    assert.equal(denied.profile.user.achievementCount, 0);
    assert.equal(denied.profile.achievements[0].status, 'denied');
    assert.ok(!denied.leaderboard.items.some(isFixtureUser));
    await db
        .update(communityEditRequests)
        .set({ status: 'rejected' })
        .where(eq(communityEditRequests.submitterUserId, id));
    const rejected = await read();
    assert.deepEqual(rejected.profile.contributions, {
        acceptedCount: 0,
        pages: [],
    });
    assert.ok(!rejected.leaderboard.editors.some(isFixtureUser));

    // With no pages even label-changing writes require no SQL.
    await db
        .update(entities)
        .set({ isDeleted: true })
        .where(eq(entities.id, entityId));
    assert.deepEqual(await readProfile('hit'), rejected.profile);
    await db
        .update(accounts)
        .set({ timeZone: 'Europe/Zagreb' })
        .where(eq(accounts.id, accountId));
    assert.deepEqual(await readProfile('origin'), rejected.profile);

    await db.delete(accountUsers).where(eq(accountUsers.userId, id));
    process.env.VERCEL_DEPLOYMENT_ID = 'deploy-a';
    for (let i = 0; i < 2; i++) {
        const missing = await profile();
        assert.equal(missing.status, 404);
        assert.equal(missing.headers.get('cache-control'), 'no-store');
        assert.match(
            missing.headers.get('server-timing') ?? '',
            /public-cache;desc="origin"/,
        );
    }
});
