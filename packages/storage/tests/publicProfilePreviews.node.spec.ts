import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    accountUsers,
    gardenPreviews,
    gardens,
    getPublicGardenCard,
    getPublicProfileGardens,
    getUser,
    publicProfileDataTables,
    publicProfileTables,
    publicReadCached,
    removeGardenPreview,
    replaceGardenPreview,
    updateGarden,
    users,
} from '@gredice/storage';
import { eq, inArray, sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { installPublicLegacyWriterGuard } from '../src/cache/publicLegacyWriterGuard';
import {
    publicReadDatabaseIdentity,
    publicWriteFence,
} from '../src/cache/publicReadCache';
import { profileBucket } from '../src/cache/publicUserScopes';
import { preparePublicCache } from './helpers/publicCache';
import {
    createTestAccount,
    createTestGarden,
    ensureFarmId,
} from './helpers/testHelpers';

function capture(gardenId: number, phase: 'day' | 'night' = 'day') {
    const captureRequestId = randomUUID();
    const pathname = `${captureRequestId}.webp`;
    return {
        gardenId,
        phase,
        captureRequestId,
        pathname,
        imageUrl: `https://example.test/${pathname}`,
        captureRequestedAt: new Date(),
        capturedAt: new Date(),
        contentType: 'image/webp',
        width: 1200,
        height: 630,
        byteSize: 100,
        sourceRevision: 'test',
        rendererVersion: 'test',
    };
}

test('dedicated preview transactions invalidate every member of the garden account', async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    const control = `public-read:v2:{${publicReadDatabaseIdentity()}}`;
    const ids: string[] = [];
    while (ids.length < 4) {
        const id = randomUUID();
        if (
            !ids.some(
                (previous) => profileBucket(previous) === profileBucket(id),
            )
        )
            ids.push(id);
    }
    const [owner, member, other, joining] = ids;
    const accountId = await createTestAccount();
    const otherAccount = await createTestAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const otherGarden = await createTestGarden({
        accountId: otherAccount,
        farmId,
    });
    await db
        .update(gardens)
        .set({ isPublic: true })
        .where(inArray(gardens.id, [gardenId, otherGarden]));
    await db
        .insert(users)
        .values(ids.map((id) => ({ id, userName: id, role: 'user' })));
    await db.insert(accountUsers).values([
        { accountId, userId: owner },
        { accountId, userId: member },
        { accountId: otherAccount, userId: other },
    ]);
    await db.transaction((tx) =>
        installPublicLegacyWriterGuard(tx, 'test-epoch'),
    );
    t.after(async () => {
        main.unavailable = witness.unavailable = false;
        await db.transaction((tx) => installPublicLegacyWriterGuard(tx, null));
        await db.delete(accountUsers).where(inArray(accountUsers.userId, ids));
        await db.delete(users).where(inArray(users.id, ids));
        await db
            .update(gardens)
            .set({ isPublic: false })
            .where(inArray(gardens.id, [gardenId, otherGarden]));
    });

    const origin = async (id: string) => {
        const account = (await getUser(id))?.accounts[0];
        return account ? getPublicProfileGardens(account.accountId) : [];
    };
    const profile = (id: string, version = 3) =>
        publicReadCached(
            `profile:v${version}:${id}`,
            () => origin(id),
            version === 3 ? publicProfileDataTables : publicProfileTables,
        );
    const reads = t.mock.method(db._.session, 'prepareQuery');
    const unrelated = async (hot = true) => {
        reads.mock.resetCalls();
        assert.equal((await profile(other))[0]?.id, otherGarden);
        assert.equal(
            reads.mock.callCount() === 0,
            hot,
            hot
                ? 'unrelated profile avoids origin'
                : 'broad fallback reaches origin',
        );
    };
    const checkMembers = async (day: string | null, night: string | null) => {
        for (const id of [owner, member]) {
            const [garden] = await profile(id);
            assert.equal(garden.id, gardenId);
            assert.equal(garden.dayPreviewImageUrl, day);
            assert.equal(garden.nightPreviewImageUrl, night);
        }
    };
    await checkMembers(null, null);
    await unrelated(false);
    await profile(other, 2);
    assert.equal((await getPublicGardenCard(gardenId))?.previewImage, null);
    const day = capture(gardenId);
    const night = capture(gardenId, 'night');
    await replaceGardenPreview(day);
    await unrelated();
    await checkMembers(day.imageUrl, null);
    reads.mock.resetCalls();
    await profile(other, 2);
    assert.ok(
        reads.mock.callCount() > 0,
        'legacy profiles follow the global revision',
    );
    assert.equal(
        (await getPublicGardenCard(gardenId))?.previewImage?.url,
        day.imageUrl,
    );
    await replaceGardenPreview(night);
    await unrelated();
    await checkMembers(day.imageUrl, night.imageUrl);

    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const raced = () =>
        publicReadCached(
            `profile:v3:${owner}`,
            async () => {
                const rows = await origin(owner);
                started.resolve();
                await resume.promise;
                return rows;
            },
            publicProfileDataTables,
            60,
        );
    const fill = raced();
    await started.promise;
    const replacement = capture(gardenId);
    await replaceGardenPreview(replacement);
    resume.resolve();
    assert.equal((await fill)[0].dayPreviewImageUrl, day.imageUrl);
    assert.equal((await raced())[0].dayPreviewImageUrl, replacement.imageUrl);
    await unrelated();
    await checkMembers(replacement.imageUrl, night.imageUrl);

    // Unique pathname violation rolls back a marked upsert. Neither witness
    // should advance or leave a pending mark behind.
    await assert.rejects(
        replaceGardenPreview({
            ...capture(gardenId),
            pathname: night.pathname,
        }),
    );
    reads.mock.resetCalls();
    await checkMembers(replacement.imageUrl, night.imageUrl);
    assert.equal(reads.mock.callCount(), 0);
    await removeGardenPreview(gardenId);
    await unrelated();
    await checkMembers(null, null);
    await removeGardenPreview(gardenId);
    reads.mock.resetCalls();
    await checkMembers(null, null);
    assert.equal(reads.mock.callCount(), 0);

    await replaceGardenPreview(capture(gardenId));
    // An older writer changes only the global UUID. A scoped completion
    // must preserve that broad change even if the writers overlap.
    const legacy = publicWriteFence();
    await legacy.before(['garden_previews']);
    const latest = capture(gardenId);
    await replaceGardenPreview(latest);
    await unrelated(false);
    await legacy.finish();
    await unrelated(false);
    await unrelated();
    if (process.env.GREDICE_TEST_DB_PROVIDER !== 'pglite') {
        assert.ok('$client' in db && db.$client instanceof Pool);
        await assert.rejects(
            db.$client.query(
                "update public.garden_previews set image_url = 'unguarded' where false",
            ),
            /Public cache fence missing for garden_previews/,
        );
    }
    await db.execute(
        sql`with changed as (update public.garden_previews set image_url = 'direct' where garden_id = ${gardenId} returning *) select * from changed`,
    );
    await unrelated(false);
    await checkMembers('direct', null);
    await db.transaction(async (tx) => {
        await tx
            .delete(gardenPreviews)
            .where(eq(gardenPreviews.gardenId, gardenId));
    });
    await unrelated(false);
    await checkMembers(null, null);

    const ownerless = await createTestAccount();
    await db
        .update(gardens)
        .set({ accountId: ownerless })
        .where(eq(gardens.id, gardenId));
    await unrelated(false);
    await replaceGardenPreview(capture(gardenId));
    await unrelated(false);
    await db.update(gardens).set({ accountId }).where(eq(gardens.id, gardenId));
    await unrelated(false);
    for (const store of [main, witness]) {
        store.unavailable = true;
        const input = capture(gardenId);
        await replaceGardenPreview(input);
        store.unavailable = false;
        await unrelated(false);
        await checkMembers(input.imageUrl, null);
    }
    main.unavailable = witness.unavailable = true;
    await assert.rejects(
        replaceGardenPreview(capture(gardenId)),
        (error: unknown) =>
            error instanceof Error &&
            error.cause instanceof Error &&
            /Public cache fence missing for garden_previews/.test(
                error.cause.message,
            ),
    );
    main.unavailable = witness.unavailable = false;

    await t.test(
        'membership committed after member lookup cannot cache the previous image',
        {
            skip:
                process.env.GREDICE_TEST_DB_PROVIDER === 'pglite' &&
                'requires independent PostgreSQL sessions',
        },
        async () => {
            const input = capture(gardenId);
            // Block queuing the old blob after the upsert and lookup, before COMMIT.
            let writing: ReturnType<typeof replaceGardenPreview> | undefined;
            await db.transaction(async (lock) => {
                await lock.execute(
                    sql`lock table garden_preview_blob_deletions in access exclusive mode`,
                );
                writing = replaceGardenPreview(input);
                for (let i = 0; ; i++) {
                    const waiting = await lock.execute(
                        sql`select 1 from pg_locks where relation = 'garden_preview_blob_deletions'::regclass and not granted`,
                    );
                    if (waiting.rows.length) break;
                    assert.ok(i < 200, 'replacement reached the blob queue');
                    await setTimeout(10);
                }
                for (const store of [main, witness]) {
                    assert.equal(
                        store.run('HGET', control, 'pending:garden_previews'),
                        '1',
                    );
                }
                await db
                    .insert(accountUsers)
                    .values({ accountId, userId: joining });
                assert.notEqual(
                    (await profile(joining))[0].dayPreviewImageUrl,
                    input.imageUrl,
                );
            });
            await writing;
            assert.equal(
                (await profile(joining))[0].dayPreviewImageUrl,
                input.imageUrl,
            );
        },
    );

    await db
        .update(gardens)
        .set({ accountId: otherAccount })
        .where(eq(gardens.id, gardenId));
    assert.deepEqual(await profile(owner), []);
    assert.deepEqual(
        (await profile(other)).map((row) => row.id),
        [gardenId, otherGarden],
    );
    const moved = capture(gardenId);
    await replaceGardenPreview(moved);
    assert.equal(
        (await profile(other)).find((row) => row.id === gardenId)
            ?.dayPreviewImageUrl,
        moved.imageUrl,
    );
    await updateGarden({ id: gardenId, isPublic: false });
    assert.deepEqual(
        (await profile(other)).map((row) => row.id),
        [otherGarden],
    );
    assert.equal(
        (await replaceGardenPreview(capture(gardenId))).status,
        'rejected',
    );
    await db
        .update(gardens)
        .set({ isDeleted: true, isPublic: true })
        .where(eq(gardens.id, gardenId));
    assert.deepEqual(
        (await profile(other)).map((row) => row.id),
        [otherGarden],
    );
});
