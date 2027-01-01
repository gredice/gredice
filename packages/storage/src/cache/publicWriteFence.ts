import { domainLiveEventTypeEntries } from '@gredice/js/liveActivity';
import { sql } from 'drizzle-orm';
import type { storage } from '../storage';
import { publicEventScopes } from './publicEventScopes';
import { markPublicWriteScopes } from './publicLegacyWriterGuard';
import {
    previewProfileBuckets,
    previewWriteScope,
} from './publicPreviewScopes';
import {
    allowUnfencedPublicWrite,
    type publicWriteFence,
} from './publicReadCache';
import { publicReadCacheActivationLock } from './publicReadMaintenance';
import { trackedPublicTables } from './publicReadTables';
import type { UserWriteScope } from './publicUserScopes';

type WriteFence = ReturnType<typeof publicWriteFence>;

// A type is trusted only for simple parameterized INSERT ... VALUES. Raw SQL,
// UPDATE/DELETE, INSERT SELECT and unfamiliar shapes invalidate all projections.
function insertedEventTypes(statement: string, params: unknown[]) {
    const insert =
        /^\s*insert\s+into\s+(?:"?public"?\.)?"?events"?\s*\(([^)]+)\)\s+values\s+((?:\(\s*(?:default|\$\d+)(?:\s*,\s*(?:default|\$\d+))*\s*\)\s*,?\s*)+)(?:returning\s+[^;]+)?;?\s*$/i.exec(
            // The time `createEvent` lets the database set.
            statement.replaceAll('statement_timestamp()', 'default'),
        );
    if (!insert) return null;
    const typeIndex = insert[1]
        .split(',')
        .findIndex((c) => c.trim().replaceAll('"', '') === 'type');
    const types: string[] = [];
    for (const row of insert[2].matchAll(/\(([^)]+)\)/g)) {
        const parameter = row[1].split(',')[typeIndex]?.trim();
        if (!parameter?.startsWith('$')) return null;
        const value = params[Number(parameter.slice(1)) - 1];
        if (typeof value !== 'string') return null;
        types.push(value);
    }
    return types.length ? types : null;
}

const publicDomainTypes = new Set(
    domainLiveEventTypeEntries.map((entry) => entry.type),
);

export function publicMutationTables(
    sql: string,
    metadata?: { type: string; tables: string[] },
    params: unknown[] = [],
) {
    return mutationEffects(sql, metadata, params).tables;
}

export function mutationEffects(
    sql: string,
    metadata?: { type: string; tables: string[] },
    params: unknown[] = [],
) {
    const targets = new Set(
        metadata && metadata.type !== 'select' ? metadata.tables : [],
    );
    // Drizzle supplies metadata for ordinary mutations. Its execute(sql) and
    // data-changing CTEs have no outer mutation metadata, so cover them too.
    const statement = sql.replace(/\/\*[\s\S]*?\*\/|--[^\r\n]*/g, ' ');
    if (/(?:^|;)\s*(?:truncate|alter\s+table|drop\s+table)\b/i.test(statement))
        return { tables: [...trackedPublicTables], signalDomain: false };
    const writes =
        /\b(?:insert\s+into|update|delete\s+from|merge\s+into)\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?([a-z_][a-z_0-9]*)"?/gi;
    for (const match of statement.matchAll(writes)) targets.add(match[1]);
    let signalDomain = false;
    if (targets.has('events')) {
        const types = insertedEventTypes(statement, params);
        signalDomain =
            !types || types.some((type) => publicDomainTypes.has(type));
        for (const scope of publicEventScopes(types)) {
            targets.add(scope);
        }
    }
    // A hard delete of these parents also mutates tracked tables through FKs.
    if (/\bdelete\s+from\b/i.test(statement)) {
        if (targets.has('gardens')) {
            targets.add('users');
            targets.add('garden_previews');
        }
        if (targets.has('users')) targets.add('garden_likes');
    }
    return {
        tables: [...targets].filter((table) => trackedPublicTables.has(table)),
        signalDomain,
    };
}

export async function fencedPublicMutation<T>(
    tx: ReturnType<typeof storage>,
    tables: string[],
    run: () => Promise<T>,
    fence: WriteFence,
    userScope?: UserWriteScope,
) {
    // The generation cannot change between a witnessed fence and the database
    // write. Hold this transaction lock before contacting either Redis store.
    await tx.execute(
        sql`select pg_advisory_xact_lock_shared(${publicReadCacheActivationLock}::bigint)`,
    );
    const preview = previewWriteScope(tx, tables);
    if (await fence.before(tables, userScope, preview)) {
        await markPublicWriteScopes(tx, tables, await fence.epochs(tables));
        if (preview) {
            const result = await run();
            preview.buckets = await previewProfileBuckets(tx, result);
            return result;
        }
    } else {
        await allowUnfencedPublicWrite(tx);
    }
    return run();
}
