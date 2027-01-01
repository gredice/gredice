import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import {
    buildMigrationIndexes,
    directConnectionString,
    pendingIndexes,
} from '../scripts/migrationIndexes';

const pending = {
    folderMillis: 2,
    sql: [
        `SELECT $index$CREATE INDEX "items_share_idx" ON "items" USING btree ((100 / "amount"),"id")$index$,
            $index$CREATE INDEX "items_amount_idx" ON "items" USING btree ("amount","id")$index$,
            $index$CREATE INDEX "parcels_idx" ON "parcels" USING btree ("id")$index$,
            $index$CREATE INDEX "items_color_idx" ON "items" USING btree ("color")$index$;`,
        '\nDROP INDEX IF EXISTS "items_old_idx";',
    ],
};

async function database(t: TestContext) {
    const session = new PGlite();
    t.after(() => session.close());
    t.mock.method(console, 'info', () => undefined);
    await session.exec(`
        create schema drizzle;
        create table drizzle.__drizzle_migrations (created_at bigint);
        insert into drizzle.__drizzle_migrations values (1);
        create table items (id serial primary key, amount integer not null);
        insert into items (amount) select n from generate_series(0, 50) n;
        create index items_old_idx on items (amount);
    `);
    async function indexes() {
        const { rows } = await session.query<{ name: string }>(
            `select relname || case when indisvalid then '' else ' unusable' end as name
            from pg_index join pg_class on pg_class.oid = indexrelid
            where indrelid = 'items'::regclass and not indisprimary order by 1`,
        );
        return rows.map(({ name }) => name);
    }
    return { session, indexes };
}

test('every marked index in the migrations is found', () => {
    const migrations = readMigrationFiles({
        migrationsFolder: './src/migrations',
    });
    const marks = migrations
        .flatMap(({ sql }) => sql)
        .join('')
        .split('$index$');
    const { builds, drops } = pendingIndexes(migrations, 0);
    assert.equal(builds.length, (marks.length - 1) / 2);
    assert.ok(builds.length >= 21 && drops.length >= 7);
    assert.ok(
        builds.every(({ name, statement }) =>
            statement.startsWith(`CREATE INDEX CONCURRENTLY "${name}" ON "`),
        ),
    );
    // A changed index needs a new name, or it is taken for the old one.
    for (const migration of migrations) {
        const own = pendingIndexes([migration], 0);
        assert.ok(!own.builds.some(({ name }) => own.drops.includes(name)));
    }
    const last = Math.max(...migrations.map((item) => item.folderMillis));
    assert.deepEqual(pendingIndexes(migrations, last), {
        builds: [],
        drops: [],
    });
});

test('a failed build keeps the old index, and the next run completes the work once', async (t) => {
    const { session, indexes } = await database(t);
    await assert.rejects(buildMigrationIndexes(session, [pending]), {
        code: '22012',
    });
    assert.deepEqual(await indexes(), [
        'items_old_idx',
        'items_share_idx unusable',
    ]);

    await session.exec('delete from items where amount = 0');
    const query = t.mock.method(session, 'query');
    const statements = () =>
        query.mock.calls.map(({ arguments: [text] }) => text);
    await buildMigrationIndexes(session, [pending]);
    assert.deepEqual(
        statements().filter((text) => text.startsWith('drop')),
        [
            'drop index concurrently "items_share_idx"',
            'drop index concurrently "items_old_idx"',
        ],
    );
    assert.deepEqual(await indexes(), ['items_amount_idx', 'items_share_idx']);
    const statistics = await session.query(
        `select from pg_stats where tablename = 'items_share_idx'`,
    );
    assert.equal(statistics.rows.length, 1);

    query.mock.resetCalls();
    await buildMigrationIndexes(session, [pending]);
    assert.ok(!statements().some((text) => /"items_(share|amount)/.test(text)));
});

test('an applied migration and an empty database need no index work', async (t) => {
    const { session, indexes } = await database(t);
    await session.exec(
        'update drizzle.__drizzle_migrations set created_at = 2',
    );
    await buildMigrationIndexes(session, [pending]);
    assert.deepEqual(await indexes(), ['items_old_idx']);
    await session.exec('drop table drizzle.__drizzle_migrations');
    await buildMigrationIndexes(session, [pending]);
    assert.deepEqual(await indexes(), ['items_old_idx']);
});

test('index builds skip the pooler and leave the rest of the address alone', () => {
    const address = 'postgresql://user:a%2F-pooler.b@ep-cool-name-123';
    const rest = '.eu-central-1.aws.neon.tech/main?sslmode=require';
    for (const host of ['-pooler', '']) {
        assert.equal(
            directConnectionString(address + host + rest),
            address + rest,
        );
    }
});
