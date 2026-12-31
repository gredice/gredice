import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import type { PGlite, Transaction } from '@electric-sql/pglite';
import { Client, Pool, type PoolClient } from '@neondatabase/serverless';
import {
    type NeonDatabase,
    drizzle as neonDrizzle,
} from 'drizzle-orm/neon-serverless';
import { migrate as neonMigrate } from 'drizzle-orm/neon-serverless/migrator';
import {
    type NodePgDatabase,
    drizzle as nodeDrizzle,
} from 'drizzle-orm/node-postgres';
import { migrate as nodeMigrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import type { PgQueryResultHKT } from 'drizzle-orm/pg-core/session';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool as PgPool } from 'pg';
import WebSocket from 'ws';
import { publicWriteFence } from './cache/publicReadCache';
import { trackPublicReadExecution } from './cache/publicReadDiagnostics';
import { standaloneUserUpdate } from './cache/publicUserScopes';
import {
    fencedPublicMutation,
    mutationEffects,
} from './cache/publicWriteFence';
import { signalDueWork, withDueWorkCommitSignals } from './dueWork';
import { neonPoolErrorDetails } from './neonPoolError';
import * as schema from './schema';

type StorageDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;
type PgliteStorageDatabase = PgliteDatabase<typeof schema>;

// Switch between test and production clients based on environment variable
const isTest = process.env.TEST_ENV === '1';

function getDbConnectionString() {
    const connectionString = process.env.POSTGRES_URL;
    if (!connectionString) {
        throw new Error('POSTGRES_URL environment variable is not set.');
    }
    return connectionString;
}

let pool: Pool | null = null;
let testPool: PgPool | null = null;
let pgliteClient: PGlite | null = null;
let pgliteStorageClient: PgliteStorageDatabase | null = null;
let nodeClient: NodePgDatabase<typeof schema> | null = null;
let neonClient: NeonDatabase<typeof schema> | null = null;

function isPgliteTest() {
    return process.env.GREDICE_TEST_DB_PROVIDER === 'pglite';
}

function getPgliteDataDir() {
    const dataDir = process.env.GREDICE_TEST_DB_PGLITE_DIR;
    if (!dataDir) {
        throw new Error(
            'GREDICE_TEST_DB_PGLITE_DIR environment variable is not set.',
        );
    }
    return dataDir;
}

function loadPgliteDriver() {
    const require = createRequire(import.meta.url);
    const pgliteModule: typeof import('@electric-sql/pglite') =
        require('@electric-sql/pglite');
    const drizzleModule: typeof import('drizzle-orm/pglite') = require('drizzle-orm/pglite');

    return {
        PGlite: pgliteModule.PGlite,
        pgliteDrizzle: drizzleModule.drizzle,
    };
}

function loadPgliteMigrator() {
    const require = createRequire(import.meta.url);
    const migratorModule: typeof import('drizzle-orm/pglite/migrator') =
        require('drizzle-orm/pglite/migrator');

    return migratorModule.migrate;
}

const PGLITE_TRANSACTION_SCOPE_WAIT_MS = 10_000;
const pgliteTransactionScope = new AsyncLocalStorage<{
    settled: Promise<void>;
}>();

// PGlite serializes every call on one connection. A call made through the
// shared client from inside a transaction callback (instead of through `tx`)
// cannot run until that transaction ends. Hold such calls here until the
// transaction settles: deliberately unawaited competing writers then run as
// before, while a call the transaction awaits (a deadlock) is rejected after a
// deadline with the offending stack and never reaches PGlite, so it cannot
// execute after the transaction rolls back.
function deferUntilPgliteTransactionSettles<T>(
    method: string,
    run: () => Promise<T>,
): Promise<T> {
    const scope = pgliteTransactionScope.getStore();
    if (!scope) {
        return run();
    }

    const deadlockError = new Error(
        `PGlite ${method} on the shared storage client waited ${PGLITE_TRANSACTION_SCOPE_WAIT_MS}ms inside an open transaction. ` +
            'PGlite has a single connection, so an awaited query here deadlocks; ' +
            'pass the transaction client through or run the query before the transaction.',
    );
    return new Promise<T>((resolve, reject) => {
        let timedOut = false;
        const timeout = setTimeout(() => {
            timedOut = true;
            reject(deadlockError);
        }, PGLITE_TRANSACTION_SCOPE_WAIT_MS);
        void scope.settled.then(() => {
            clearTimeout(timeout);
            if (!timedOut) {
                run().then(resolve, reject);
            }
        });
    });
}

function runInPgliteTransactionScope<T>(run: () => Promise<T>): Promise<T> {
    let settle: () => void = () => {};
    const settled = new Promise<void>((resolve) => {
        settle = resolve;
    });
    const result = pgliteTransactionScope.run({ settled }, run);
    result.then(settle, settle);
    return result;
}

function guardPgliteTransactionDeadlocks(client: PGlite) {
    const transaction = client.transaction.bind(client);
    const query = client.query.bind(client);
    const exec = client.exec.bind(client);

    client.transaction = <T>(callback: (tx: Transaction) => Promise<T>) =>
        deferUntilPgliteTransactionSettles('transaction', () =>
            runInPgliteTransactionScope(() => transaction(callback)),
        );
    client.query = <T>(...args: Parameters<PGlite['query']>) =>
        deferUntilPgliteTransactionSettles('query', () => query<T>(...args));
    client.exec = (...args: Parameters<PGlite['exec']>) =>
        deferUntilPgliteTransactionSettles('exec', () => exec(...args));
}

function pgliteStorage() {
    if (!pgliteStorageClient) {
        console.debug('Instantiating PgliteDatabase for testing');
        const { PGlite: PGliteClient, pgliteDrizzle } = loadPgliteDriver();
        pgliteClient = new PGliteClient(getPgliteDataDir());
        guardPgliteTransactionDeadlocks(pgliteClient);
        pgliteStorageClient = pgliteDrizzle(pgliteClient, { schema });
    }
    return pgliteStorageClient;
}

function nodePgStorage() {
    if (!nodeClient) {
        console.debug('Instantiating NodePgDatabase for testing');
        if (!testPool) {
            testPool = new PgPool({
                connectionString: getDbConnectionString(),
            });
        }
        nodeClient = nodeDrizzle(testPool, { schema });
    }
    return nodeClient;
}

class NeonStorageClient extends Client {
    constructor(config?: ConstructorParameters<typeof Client>[0]) {
        super(config);
        // Node's native WebSocket emits a code-less ErrorEvent when a peer
        // ends TCP without a close handshake, even after our idle eviction.
        // ws lets the driver distinguish intentional end from unexpected loss.
        this.neonConfig.webSocketConstructor = WebSocket;
    }
}

/**
 * Listens to a connection while somebody holds it. Losing it would end the
 * process without a listener, although the query already rejects for its caller,
 * who may try again. Drizzle never gives back a connection that is lost at
 * `begin`: ten of those would leave no room for any other query.
 */
function leavePool(this: PoolClient, error: Error) {
    this.release(error);
    // The holder may still give it back.
    this.release = () => undefined;
}

function neonStorage() {
    if (!pool) {
        const neonPool = new Pool({
            connectionString: getDbConnectionString(),
        });
        // Neon overrides the PoolConfig Client option in its constructor.
        neonPool.Client = NeonStorageClient;
        // The driver removes a failed idle client before emitting this event.
        // Handle it before first use so background disconnects cannot become
        // uncaught errors. Query/transaction rejections still reach their callers.
        neonPool.on('error', (error: unknown) => {
            console.error('Neon pool background connection error', {
                event: 'storage.neon.pool.error',
                error: neonPoolErrorDetails(error),
                totalCount: neonPool.totalCount,
                idleCount: neonPool.idleCount,
                waitingCount: neonPool.waitingCount,
            });
        });
        neonPool.on('acquire', (client: PoolClient) => {
            client.on('error', leavePool);
        });
        neonPool.on('release', (_error: unknown, client: PoolClient) => {
            client.off('error', leavePool);
        });
        pool = neonPool;
    }
    if (!neonClient) {
        neonClient = neonDrizzle({
            client: pool,
            schema,
        });
    }
    return neonClient;
}

export function storage(): StorageDatabase {
    const client = storageClient();
    installDueWorkTransactionSignals(client);
    return client;
}

function installDueWorkTransactionSignals(
    client: StorageDatabase,
    parentFence?: ReturnType<typeof publicWriteFence>,
) {
    if (dueWorkTransactionClients.has(client)) return;
    dueWorkTransactionClients.add(client);
    const session = client._.session;
    if (
        (!isTest || process.env.GREDICE_TEST_PUBLIC_CACHE === '1') &&
        !publicMutationSessions.has(session)
    ) {
        const prepare = session.prepareQuery.bind(session);
        session.prepareQuery = (...args) => {
            const prepared = prepare(...args);
            trackPublicReadExecution(prepared, args[2] !== undefined);
            const { tables, signalDomain } = mutationEffects(
                args[0].sql,
                args[5],
                args[0].params,
            );
            // Also covers bulk writes and corrections outside createEvent.
            // Inside a transaction the hint is buffered until COMMIT. Standalone
            // writes with no cache scopes resolve after PostgreSQL autocommit.
            if (signalDomain) {
                const execute = prepared.execute.bind(prepared);
                prepared.execute = async (...params) => {
                    const value = await execute(...params);
                    await signalDueWork('live-domain');
                    return value;
                };
            }
            if (tables.length) {
                const execute = prepared.execute.bind(prepared);
                prepared.execute = (...params) => {
                    if (parentFence) {
                        return fencedPublicMutation(
                            client,
                            tables,
                            () => execute(...params),
                            parentFence,
                            standaloneTransactions.has(client)
                                ? standaloneUserUpdate(args[0], args[5])
                                : undefined,
                        );
                    }
                    // Use the ordinary transaction wrapper so its Redis fence is
                    // released only after PostgreSQL acknowledges the commit.
                    return client.transaction((tx) => {
                        // Only this internal transaction can safely narrow the
                        // table-wide guard grant to a single statement.
                        standaloneTransactions.add(tx);
                        return tx._.session
                            .prepareQuery(...args)
                            .execute(...params);
                    });
                };
            }
            return prepared;
        };
        publicMutationSessions.add(session);
    }

    const transaction = client.transaction.bind(client);
    client.transaction = (callback, config) =>
        withDueWorkCommitSignals(async () => {
            const fence = parentFence ?? publicWriteFence();
            let callbackFailed = false;
            let rollbackCause: unknown;
            try {
                const value = await transaction(async (tx) => {
                    installDueWorkTransactionSignals(tx, fence);
                    try {
                        return await callback(tx);
                    } catch (error) {
                        callbackFailed = true;
                        rollbackCause = error;
                        throw error;
                    }
                }, config);
                // Nested savepoints are not commits.
                if (!parentFence) await fence.finish({ value });
                return value;
            } catch (error) {
                // Drizzle rethrows the callback error only after the rollback
                // succeeds. Commit or transport errors leave readers fenced.
                if (!parentFence && callbackFailed && error === rollbackCause)
                    await fence.finish();
                throw error;
            }
        });
}

const standaloneTransactions = new WeakSet<StorageDatabase>();
const publicMutationSessions = new WeakSet<StorageDatabase['_']['session']>();
const dueWorkTransactionClients = new WeakSet<StorageDatabase>();

function storageClient(): StorageDatabase {
    if (isTest) {
        if (isPgliteTest()) {
            return pgliteStorage();
        }

        return nodePgStorage();
    }

    return neonStorage();
}

export async function migrate() {
    if (isTest) {
        if (isPgliteTest()) {
            await loadPgliteMigrator()(pgliteStorage(), {
                migrationsFolder: './src/migrations',
            });
            return;
        }

        await nodeMigrate(nodePgStorage(), {
            migrationsFolder: './src/migrations',
        });
    } else {
        await neonMigrate(neonStorage(), {
            migrationsFolder: './src/migrations',
        });
    }
}

export async function closeStorage() {
    if (isTest) {
        if (pgliteClient) {
            await pgliteClient.close();
            pgliteClient = null;
            pgliteStorageClient = null;
        }
        if (testPool) {
            await testPool.end();
            testPool = null;
        }
        nodeClient = null;
        return;
    }
    // Non-test close (not used in tests, but safe to have)
    if (pool) {
        await pool.end();
    }
    pool = null;
    neonClient = null;
}
