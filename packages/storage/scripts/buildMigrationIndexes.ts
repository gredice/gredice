import { setTimeout } from 'node:timers/promises';
import { Client } from '@neondatabase/serverless';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import WebSocket from 'ws';
import { neonPoolErrorDetails } from '../src/neonPoolError';
import {
    buildMigrationIndexes,
    directConnectionString,
} from './migrationIndexes';

async function build() {
    const connectionString = process.env.POSTGRES_URL;
    if (!connectionString) {
        throw new Error('POSTGRES_URL environment variable is not set.');
    }
    const client = new Client({
        connectionString: directConnectionString(connectionString),
        connectionTimeoutMillis: 30_000,
        // Longer than the server's own limit, for a connection that went silent.
        query_timeout: 6 * 60_000,
    });
    client.neonConfig.webSocketConstructor = WebSocket;
    // The query that needed a lost connection rejects by itself.
    client.on('error', () => undefined);
    try {
        await client.connect();
        await buildMigrationIndexes(
            client,
            readMigrationFiles({ migrationsFolder: './src/migrations' }),
        );
    } finally {
        // Waiting for this would never end after a lost connection.
        client.end().catch(() => undefined);
    }
}

process.exitCode = 1;
// Every attempt continues where the last one stopped.
for (const attempt of [1, 2, 3]) {
    try {
        await build();
        process.exitCode = 0;
        break;
    } catch (error) {
        // Driver errors may contain clients and connection strings.
        console.error('Building indexes failed.', {
            attempt,
            error: neonPoolErrorDetails(error),
        });
        if (attempt < 3) await setTimeout(5000);
    }
}
