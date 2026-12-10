import { knownEventTypes } from '../repositories/events/knownEventTypes';
import { publicWriteFence } from './publicReadCache';
import { trackedPublicTables } from './publicReadTables';

type WriteFence = ReturnType<typeof publicWriteFence>;

// A type is trusted only for simple parameterized INSERT ... VALUES. Raw SQL,
// UPDATE/DELETE, INSERT SELECT and unfamiliar shapes invalidate all projections.
function insertedEventTypes(statement: string, params: unknown[]) {
    const insert =
        /^\s*insert\s+into\s+(?:"?public"?\.)?"?events"?\s*\(([^)]+)\)\s+values\s+((?:\(\s*(?:default|\$\d+)(?:\s*,\s*(?:default|\$\d+))*\s*\)\s*,?\s*)+)(?:returning\s+[^;]+)?;?\s*$/i.exec(
            statement,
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

const unrelatedToGarden = new Set<string>([
    ...Object.values(knownEventTypes.checkout),
    ...Object.values(knownEventTypes.delivery),
    ...Object.values(knownEventTypes.transactions),
    ...Object.values(knownEventTypes.invoices),
    ...Object.values(knownEventTypes.receipts),
    ...Object.values(knownEventTypes.payouts),
    ...Object.values(knownEventTypes.tutorialChecklist),
    ...Object.values(knownEventTypes.users),
    ...Object.values(knownEventTypes.accounts),
]);

export function publicMutationTables(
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
    if (/\b(?:truncate|alter\s+table|drop\s+table)\b/i.test(statement))
        return [...trackedPublicTables];
    const writes =
        /\b(?:insert\s+into|update|delete\s+from|merge\s+into)\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?([a-z_][a-z_0-9]*)"?/gi;
    for (const match of statement.matchAll(writes)) targets.add(match[1]);
    if (targets.has('events')) {
        const types = insertedEventTypes(statement, params);
        if (!types || types.some((type) => !unrelatedToGarden.has(type)))
            targets.add('events:garden');
        if (
            !types ||
            types.includes(knownEventTypes.raisedBedFields.plantPlace)
        )
            targets.add('events:plant-placements');
    }
    return [...targets].filter((table) => trackedPublicTables.has(table));
}

function knownStatementRejection(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    if (
        'code' in error &&
        typeof error.code === 'string' &&
        /^(22|23|40|42|P0)\w{3}$/.test(error.code)
    )
        return true;
    return 'cause' in error && knownStatementRejection(error.cause);
}

export async function fencedPublicMutation<T>(
    tables: string[],
    run: () => Promise<T>,
    unfenced: () => Promise<T>,
    transaction?: WriteFence,
) {
    const fence = transaction ?? publicWriteFence();
    if (!(await fence.before(tables))) return unfenced();
    try {
        const value = await run();
        if (!transaction) await fence.finish();
        return value;
    } catch (error) {
        // A provider disconnect while committing has an unknown outcome.
        // Leave the fence in Redis until it can safely be recovered.
        if (!transaction && knownStatementRejection(error))
            await fence.finish();
        throw error;
    }
}
