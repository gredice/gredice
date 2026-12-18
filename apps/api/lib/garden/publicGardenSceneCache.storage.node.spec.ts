import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    closeStorage,
    events,
    farms,
    gardenBlocks,
    gardenLikes,
    gardenStacks,
    gardens,
    getPublicGardenCard,
    knownEventTypes,
    operations,
    publicReadCached,
    raisedBedFields,
    raisedBeds,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../../../../packages/storage/src/cache/publicReadProjections';
import { preparePublicCache } from '../../../../packages/storage/tests/helpers/publicCache';
import routes from '../../app/api/_handlers/gardensRoutes';

const tables = [
    'gardens',
    'accounts',
    'farms',
    'garden_stacks',
    'garden_blocks',
    'raised_beds',
    'raised_bed_fields',
    'events:garden',
    'operations',
];
const deps = publicReadDependencies(tables);

test('only the reviewed public scene and canonical positive int32 IDs can cross builds', () => {
    const prefix = 'garden:public-scene:v3:';
    for (const id of ['1', '42', '2147483647'])
        assert.ok(isSharedPublicProjection(`${prefix}${id}`, deps));
    for (const id of [
        '',
        '0',
        '01',
        '-1',
        '+1',
        ' 1',
        '1\n',
        '1.0',
        '1e2',
        '1:private',
        '2147483648',
        '10000000000',
    ])
        assert.ok(!isSharedPublicProjection(`${prefix}${id}`, deps), id);
    for (const key of [
        'garden:public-scene:v2:1',
        'garden:public-scene:v4:1',
        'garden:scene:v3:1',
    ])
        assert.ok(!isSharedPublicProjection(key, deps), key);
    for (const changed of [
        ...tables.map((table) => tables.filter((t) => t !== table)),
        [...tables, 'account_users'],
        tables.map((table) =>
            table === 'events:garden' ? 'events:plant-placements' : table,
        ),
    ])
        assert.ok(
            !isSharedPublicProjection(
                `${prefix}1`,
                publicReadDependencies(changed),
            ),
        );
});

test('public garden requests reuse a scene across deployments while checking the card on every read', {
    skip: !process.env.GREDICE_TEST_DB_PROVIDER,
}, async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = { ...env, VERCEL_ENV: 'production' };
    const deploy = (id: string) => {
        process.env.VERCEL_DEPLOYMENT_ID = `deploy-${id}`;
        process.env.VERCEL_GIT_COMMIT_SHA = `commit-${id}`;
    };
    deploy('a');
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    t.after(closeStorage);
    const { db, main, witness } = fixture;

    const accountId = randomUUID();
    const userId = randomUUID();
    const blockId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    await db.insert(users).values({
        id: userId,
        userName: 'secret@example.test',
        displayName: 'Ana',
        role: 'user',
    });
    await db.insert(accountUsers).values({ accountId, userId });
    const [farm] = await db
        .insert(farms)
        .values({ name: 'Farm', latitude: 45, longitude: 16 })
        .returning();
    const [garden] = await db
        .insert(gardens)
        .values({ accountId, farmId: farm.id, name: 'Vrt', isPublic: true })
        .returning();
    const gardenId = garden.id;
    await db.insert(gardenBlocks).values({
        id: blockId,
        gardenId,
        name: 'Raised_Bed',
        paidSunflowers: 999,
    });
    await db
        .insert(gardenStacks)
        .values({ gardenId, positionX: 0, positionY: 1, blocks: [blockId] });
    const [bed] = await db
        .insert(raisedBeds)
        .values({ gardenId, accountId, blockId, name: 'Bed' })
        .returning();
    const [field] = await db
        .insert(raisedBedFields)
        .values({ raisedBedId: bed.id, positionIndex: 0 })
        .returning();
    const [task] = await db
        .insert(operations)
        .values({
            gardenId,
            accountId,
            raisedBedId: bed.id,
            raisedBedFieldId: field.id,
            entityId: 31,
            entityTypeName: 'operation',
        })
        .returning();
    const fieldEvent = (type: string, data: object) => ({
        aggregateId: `${bed.id}|0`,
        type,
        data,
        version: 1,
    });
    const operationEvent = (type: string, data: object) => ({
        aggregateId: String(task.id),
        type,
        data,
        version: 1,
    });
    const blockDetails = {
        blockedBy: 'secret',
        reasonCode: 'other',
        note: 'secret',
        images: ['secret'],
    };
    const fieldTypes = knownEventTypes.raisedBedFields;
    const taskTypes = knownEventTypes.operations;
    await db.insert(events).values([
        fieldEvent(fieldTypes.plantPlace, {
            plantSortId: 101,
            purchase: {
                cartItemId: 123,
                currency: 'eur',
                euroAmountCents: 500,
            },
        }),
        fieldEvent(fieldTypes.plantUpdate, {
            assignedUserId: userId,
            assignedBy: 'secret',
        }),
        fieldEvent(fieldTypes.plantBlock, blockDetails),
        fieldEvent(fieldTypes.weedStateSet, {
            level: 'light',
            notes: 'secret',
        }),
        operationEvent(taskTypes.schedule, {
            scheduledDate: '2026-12-01',
            requestNote: 'secret',
        }),
    ]);

    const read = async (source: 'hit' | 'origin' | 'missing') => {
        const response = await routes.getByGardenIdPublic.request(
            `/${gardenId}/public`,
        );
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(response.status, source === 'missing' ? 404 : 200);
        const result = await response.json();
        if (source === 'missing') {
            assert.deepEqual(result, { error: 'Garden not found' });
            assert.doesNotMatch(
                response.headers.get('server-timing') ?? '',
                /public-cache/,
            );
        } else {
            assert.ok(
                response.headers
                    .get('server-timing')
                    ?.includes(`public-cache;desc="${source}"`),
            );
            assert.doesNotMatch(
                JSON.stringify(result),
                /secret|assignedBy|assignedUser|blockedBy|paidSunflowers|purchase|cartItemId|accountId|"owner"/,
            );
        }
        return result;
    };

    // Isolate the eight scene statements from the separate card fill.
    await getPublicGardenCard(gardenId);
    await publicReadCached(
        `garden:public-scene:v2:${gardenId}`,
        async () => ({ secret: 'old scene' }),
        tables,
    );
    const legacy = main.fills.get(deps);
    assert.ok(legacy);
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const first = await read('origin');
    const cold = queries.mock.callCount();
    assert.equal(cold, 8);
    assert.equal(first.members[0].displayName, 'Ana');
    assert.equal(first.raisedBeds[0].isValid, true);
    assert.equal(first.raisedBeds[0].fields[0].plantCycles[0].plantSortId, 101);
    assert.equal(first.queuedTasks[0].status, 'planned');
    const key = main.fills.get(deps);
    assert.ok(key && key !== legacy);
    assert.doesNotMatch(
        main.run('HGET', key, 'data'),
        /secret|members|previewImage|likeCount|userName|cartItemId|paidSunflowers/,
    );
    deploy('b');
    queries.mock.resetCalls();
    assert.deepEqual(await read('hit'), first);
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        `scene SQL across deployments: ${cold} then ${queries.mock.callCount()}`,
    );

    process.env.VERCEL_ENV = 'preview';
    assert.deepEqual(await read('origin'), first);
    process.env.VERCEL_ENV = 'production';
    assert.deepEqual(await read('hit'), first);

    await db.delete(accountUsers).where(eq(accountUsers.accountId, accountId));
    assert.deepEqual(await read('hit'), { ...first, members: [] });
    await db.insert(gardenLikes).values({ gardenId, userId });
    assert.equal((await read('hit')).likeCount, 1);

    await db.update(farms).set({ latitude: 46 }).where(eq(farms.id, farm.id));
    assert.equal((await read('origin')).latitude, 46);
    await db
        .update(gardenBlocks)
        .set({ rotation: 2 })
        .where(eq(gardenBlocks.id, blockId));
    assert.equal((await read('origin')).stacks[0][1][0].rotation, 2);
    await db
        .update(gardenStacks)
        .set({ blocks: [] })
        .where(eq(gardenStacks.gardenId, gardenId));
    assert.equal((await read('origin')).raisedBeds[0].isValid, false);

    await db.insert(events).values({
        type: knownEventTypes.raisedBeds.weedStateSet,
        version: 1,
        aggregateId: String(bed.id),
        data: { level: 'heavy', notes: 'secret' },
    });
    assert.equal((await read('origin')).raisedBeds[0].weedState.level, 'heavy');
    await db
        .update(raisedBeds)
        .set({ name: 'Updated' })
        .where(eq(raisedBeds.id, bed.id));
    assert.equal(
        (await read('origin')).queuedTasks[0].targetLabel,
        'Polje 1 • Updated',
    );
    await db
        .insert(events)
        .values(fieldEvent(fieldTypes.plantUpdate, { status: 'sowed' }));
    assert.equal(
        (await read('origin')).raisedBeds[0].fields[0].plantStatus,
        'sowed',
    );

    await db.insert(events).values(
        operationEvent(taskTypes.assign, {
            assignedUserIds: [userId],
            assignedBy: 'secret',
        }),
    );
    assert.equal((await read('origin')).queuedTasks[0].status, 'assigned');
    await db
        .update(users)
        .set({ displayName: 'secret' })
        .where(eq(users.id, userId));
    assert.equal((await read('hit')).queuedTasks[0].status, 'assigned');
    await db
        .update(operations)
        .set({ isAccepted: true })
        .where(eq(operations.id, task.id));
    assert.equal((await read('origin')).queuedTasks[0].status, 'confirmed');
    await db.insert(events).values([
        operationEvent(taskTypes.block, blockDetails),
        operationEvent(taskTypes.complete, {
            completedBy: 'secret',
            images: ['secret'],
            notes: 'secret',
        }),
    ]);
    const applied = await read('origin');
    assert.equal(
        applied.raisedBeds[0].appliedOperations[0].status,
        'pendingVerification',
    );
    assert.equal(applied.queuedTasks[0].blockNote, null);
    assert.deepEqual(applied.queuedTasks[0].blockImageUrls, []);
    assert.deepEqual(await read('hit'), applied);
    await db
        .update(raisedBedFields)
        .set({ isDeleted: true })
        .where(eq(raisedBedFields.id, field.id));
    const removed = await read('origin');
    assert.deepEqual(removed.raisedBeds[0].fields, []);
    assert.deepEqual(removed.raisedBeds[0].appliedOperations, []);

    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await read('origin'), removed);
        assert.ok(queries.mock.callCount() > 0);
        store.unavailable = false;
    }

    // Revocation marked only on the secondary must defeat a surviving payload.
    main.unavailable = true;
    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, gardenId));
    main.unavailable = false;
    deploy('a');
    assert.equal(main.run('EXISTS', key), 1);
    await read('missing');
    await db
        .update(gardens)
        .set({ isPublic: true })
        .where(eq(gardens.id, gardenId));
    await read('origin');
    await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(eq(gardens.id, gardenId));
    deploy('b');
    await read('missing');
});
