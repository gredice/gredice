import assert from 'node:assert/strict';
import test from 'node:test';
import { sql } from 'drizzle-orm';
import {
    installPublicLegacyWriterGuard,
    markPublicWriteScopes,
} from '../src/cache/publicLegacyWriterGuard';
import { publicReadCacheActivationLock } from '../src/cache/publicReadMaintenance';
import { publicMutationTables } from '../src/cache/publicWriteFence';
import { createTestDb } from './testDb';

function isPool(value: unknown): value is {
    connect(): Promise<{
        query(statement: string): Promise<unknown>;
        release(): void;
    }>;
} {
    return (
        typeof value === 'object' &&
        value !== null &&
        'connect' in value &&
        typeof value.connect === 'function'
    );
}

test('PostgreSQL excludes legacy deployed writers during an active epoch and drains them during activation', {
    skip:
        process.env.GREDICE_TEST_DB_PROVIDER === 'pglite' &&
        'requires independent PostgreSQL sessions',
}, async (t) => {
    const db = createTestDb();
    const epoch = 'current-test-epoch';
    const who = 'cache-legacy-guard-fixture';
    const install = (value: string | null) =>
        db.transaction(async (tx) => {
            await tx.execute(
                sql`select pg_advisory_xact_lock(${publicReadCacheActivationLock}::bigint)`,
            );
            await installPublicLegacyWriterGuard(tx, value);
        });
    assert.ok('$client' in db && isPool(db.$client));
    const old = await db.$client.connect();
    t.after(async () => {
        await old.query('rollback');
        old.release();
        await install(null);
        await db.transaction(async (tx) => {
            await tx.execute(
                sql`delete from events where aggregate_id = 'guard-test'`,
            );
            await tx.execute(
                sql`delete from gardens where account_id = ${who}`,
            );
            await tx.execute(sql`delete from farms where name = ${who}`);
            await tx.execute(sql`delete from users where id = ${who}`);
            await tx.execute(sql`delete from accounts where id = ${who}`);
        });
    });

    await install(epoch);
    const gardenWrite =
        'update public.gardens as g set is_public = g.is_public where false';
    const addEvent = (type: string) =>
        sql`insert into public.events(type, version, aggregate_id) values (${type}, 1, 'guard-test')`;
    await assert.rejects(old.query(gardenWrite), /current deployment/);
    await assert.rejects(
        old.query('truncate public.events cascade'),
        /current deployment/,
    );
    await old.query(
        "insert into public.events (type, version, aggregate_id) values ('delivery.request.created', 1, 'guard-test')",
    );
    await assert.rejects(
        old.query(
            "update public.events set type = 'pricing.catalog.published' where aggregate_id = 'guard-test'",
        ),
        /events:price-list/,
    );
    await assert.rejects(
        db.transaction(async (tx) => {
            await markPublicWriteScopes(tx, ['gardens'], ['superseded']);
            await tx.execute(sql.raw(gardenWrite));
        }),
        (error: unknown) =>
            error instanceof Error &&
            error.cause instanceof Error &&
            /current deployment/.test(error.cause.message),
    );
    await db.transaction(async (tx) => {
        await markPublicWriteScopes(tx, ['gardens'], [epoch]);
        await markPublicWriteScopes(tx, ['events:outlet'], [epoch]);
        await tx.execute(sql.raw(gardenWrite));
        await tx.execute(addEvent('checkout.stripeAttempt.released'));
    });
    await assert.rejects(old.query(gardenWrite), /current deployment/);

    // Database-managed cascades fire triggers on child tables. The writer
    // must mark the child generations before it deletes a parent garden.
    const deleteScopes = publicMutationTables(
        'delete from public.gardens as garden where id = $1',
    );
    assert.ok(
        ['gardens', 'garden_previews', 'users', 'garden_likes'].every((s) =>
            deleteScopes.includes(s),
        ),
    );
    const gardenId = await db.transaction(async (tx) => {
        await markPublicWriteScopes(
            tx,
            ['accounts', 'users', 'farms', 'gardens', 'garden_likes'],
            [epoch],
        );
        await tx.execute(
            sql`insert into accounts(id, updated_at) values (${who}, now())`,
        );
        await tx.execute(
            sql`insert into users(id, username, role, updated_at) values (${who}, ${who}, 'user', now())`,
        );
        const f = await tx.execute(
            sql`insert into farms(name, latitude, longitude, updated_at) values (${who}, 0, 0, now()) returning id`,
        );
        const g = await tx.execute(
            sql`insert into gardens(account_id, farm_id, name, updated_at) values (${who}, ${f.rows[0].id}, ${who}, now()) returning id`,
        );
        await tx.execute(
            sql`insert into garden_likes(user_id, garden_id) values (${who}, ${g.rows[0].id})`,
        );
        return g.rows[0].id;
    });
    const deleteGarden = sql`delete from gardens as garden where garden.id = ${gardenId}`;
    await assert.rejects(
        db.transaction(async (tx) => {
            await markPublicWriteScopes(tx, ['gardens'], [epoch]);
            await tx.execute(deleteGarden);
        }),
        (error: unknown) =>
            error instanceof Error &&
            error.cause instanceof Error &&
            /Public cache fence missing/.test(error.cause.message),
    );
    await db.transaction(async (tx) => {
        await markPublicWriteScopes(tx, deleteScopes, [epoch]);
        await tx.execute(deleteGarden);
        const likes = await tx.execute(
            sql`select id from garden_likes where garden_id = ${gardenId}`,
        );
        assert.equal(likes.rows.length, 0);
    });

    await install(null);
    await old.query('begin');
    await old.query(gardenWrite);
    const lock = await db.execute(
        sql`select pg_try_advisory_xact_lock(${publicReadCacheActivationLock}::bigint) as obtained`,
    );
    assert.equal(lock.rows[0]?.obtained, false);
    await old.query('rollback');

    await old.query('begin isolation level repeatable read');
    await old.query('select key from settings limit 1');
    await install('next-epoch');
    await assert.rejects(old.query(gardenWrite), /current deployment/);
});
