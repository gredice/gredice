import { setTimeout } from 'node:timers/promises';

type Session = {
    query: <Row extends Record<string, unknown>>(
        text: string,
        values?: unknown[],
    ) => Promise<{ rows: Row[] }>;
};

type Migration = { folderMillis: number; sql: string[] };

/**
 * A concurrent build needs a session of its own, which Neon's pooler doesn't
 * give. The direct host is the same one without "-pooler".
 */
export function directConnectionString(connectionString: string) {
    return connectionString.replace(/(@[^@/?]+)-pooler\./, '$1.');
}

/** What the migrations after `applied` build between $index$ marks, and drop. */
export function pendingIndexes(migrations: Migration[], applied: number) {
    const sql = migrations
        .filter(({ folderMillis }) => folderMillis > applied)
        .map((migration) => migration.sql.join('\n'))
        .filter((text) => text.includes('$index$'))
        .join('\n');
    return {
        builds: Array.from(
            sql.matchAll(/\$index\$CREATE (INDEX "(\w+)" ON .+?)\$index\$/gs),
            ([, index, name]) => ({
                name,
                statement: index.replace('INDEX', 'CREATE INDEX CONCURRENTLY'),
            }),
        ),
        drops: Array.from(
            sql.matchAll(/^DROP INDEX IF EXISTS "(\w+)"/gm),
            ([, name]) => name,
        ),
    };
}

// The table or column only comes with the migration, which then also builds the
// index.
function isMissingTarget(error: unknown) {
    return (
        error instanceof Error &&
        'code' in error &&
        (error.code === '42P01' || error.code === '42703')
    );
}

/**
 * A migration is one transaction. Building or dropping an index there blocks
 * requests to the table until all of it ends. This does the same work
 * beforehand without blocking anyone, and the migration then finds it done.
 */
export async function buildMigrationIndexes(
    session: Session,
    migrations: Migration[],
) {
    const journal = await session.query<{ exists: boolean }>(
        `select to_regclass('drizzle.__drizzle_migrations') is not null as exists`,
    );
    // Nobody uses an empty database.
    if (!journal.rows[0]?.exists) return;
    const latest = await session.query<{ applied: number }>(
        'select coalesce(max(created_at), 0)::float8 as applied from drizzle.__drizzle_migrations',
    );
    const { builds, drops } = pendingIndexes(
        migrations,
        latest.rows[0]?.applied ?? 0,
    );
    if (!builds.length) return;

    // A build waits for older transactions, but blocks nobody meanwhile.
    await session.query('set lock_timeout = 0');
    await session.query(`set statement_timeout = '5min'`);
    // Frees the lock below if this process disappears without a word.
    await session.query(`set idle_session_timeout = '1min'`);

    // Another deployment, or a run that lost its connection, may still build.
    // Ask repeatedly instead of waiting in the database, where that build would
    // in turn wait for this query to end.
    for (let attempt = 1; ; attempt += 1) {
        const lock = await session.query<{ acquired: boolean }>(
            `select pg_try_advisory_lock(hashtext('migration-indexes')) as acquired`,
        );
        if (lock.rows[0]?.acquired) break;
        if (attempt === 1) console.info('Waiting for another index build.');
        if (attempt === 300) throw new Error('Another index build goes on.');
        await setTimeout(1000);
    }

    const names = builds.map(({ name }) => name);
    const existing = await session.query<{
        name: string;
        usable: boolean;
        definition: string;
    }>(
        `select relname as name, indisvalid as usable,
            pg_get_indexdef(indexrelid) as definition
        from pg_index join pg_class on pg_class.oid = indexrelid
        where relnamespace = 'public'::regnamespace and relname = any($1)`,
        [[...names, ...drops]],
    );
    const indexes = new Map(existing.rows.map((row) => [row.name, row]));
    // The last line before a failure names the index that caused it.
    for (const { name, statement } of builds) {
        const index = indexes.get(name);
        if (index?.usable) {
            console.info(`Already there: ${index.definition}`);
            continue;
        }
        console.info(`Building ${name}.`);
        // An interrupted build leaves an index that PostgreSQL never reads.
        if (index) await session.query(`drop index concurrently "${name}"`);
        const start = Date.now();
        try {
            await session.query(statement);
            console.info(`Built in ${Date.now() - start} ms.`);
        } catch (error) {
            if (!isMissingTarget(error)) throw error;
            console.info('Left to the migration.');
        }
    }

    // Only ANALYZE collects statistics for computed values in an index.
    const computed = await session.query<{ table: string }>(
        `select distinct indrelid::regclass::text as table
        from pg_index join pg_class on pg_class.oid = indexrelid
        where indexprs is not null
            and relnamespace = 'public'::regnamespace and relname = any($1)`,
        [names],
    );
    for (const { table } of computed.rows) {
        console.info(`Analyzing ${table}.`);
        await session.query(`analyze ${table}`);
    }

    for (const name of drops.filter((name) => indexes.has(name))) {
        console.info(`Dropping ${name}.`);
        await session.query(`drop index concurrently "${name}"`);
    }
    console.info('Indexes are ready for the migration.');
}
