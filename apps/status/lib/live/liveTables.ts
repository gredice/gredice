import 'server-only';
import { TableClient, type TransactionAction } from '@azure/data-tables';
import { statusStorageToken } from '../statusStorageToken';

const endpoint = 'https://gredicestatus.table.core.windows.net';

export function liveTables(role: 'reader' | 'writer' | 'checkpoint') {
    const client = {
        reader: process.env.STATUS_LIVE_AZURE_READER_ID,
        writer: process.env.STATUS_LIVE_AZURE_WRITER_ID,
        checkpoint: process.env.STATUS_LIVE_AZURE_CHECKPOINT_ID,
    }[role]?.trim();
    // Only shared within a request. No ambient credentials, account keys or
    // configurable storage hosts. Exchange lazily so an empty flush costs zero.
    let token: Promise<string> | undefined;
    function table(name: string) {
        return new TableClient(
            endpoint,
            name,
            {
                async getToken() {
                    token ??= statusStorageToken(client);
                    return {
                        token: await token,
                        expiresOnTimestamp: Date.now() + 60_000,
                    };
                },
            },
            { retryOptions: { maxRetries: 0 } },
        );
    }
    return {
        system: table('LiveSystemActivity'),
        domain: table('LiveDomainActivity'),
    };
}

export function statusIs(error: unknown, ...codes: number[]) {
    return (
        typeof error === 'object' &&
        error !== null &&
        'statusCode' in error &&
        typeof error.statusCode === 'number' &&
        codes.includes(error.statusCode)
    );
}

export async function getRow(
    table: TableClient,
    partitionKey: string,
    rowKey: string,
    signal: AbortSignal,
) {
    try {
        return await table.getEntity<Record<string, unknown>>(
            partitionKey,
            rowKey,
            { abortSignal: signal },
        );
    } catch (error) {
        if (statusIs(error, 404)) return null;
        throw error;
    }
}

export async function rowRange(
    table: TableClient,
    partition: string,
    start: string,
    end: string,
    limit: number,
    signal: AbortSignal,
) {
    const filter = `PartitionKey eq '${partition}' and RowKey ge '${start}' and RowKey lt '${end}'`;
    const pages = table
        .listEntities<Record<string, unknown>>({
            queryOptions: { filter },
            abortSignal: signal,
        })
        .byPage({ maxPageSize: Math.min(1000, limit) });
    const rows: (Record<string, unknown> & { rowKey: string; etag: string })[] =
        [];
    for await (const page of pages) {
        for (const row of page) {
            if (
                row.partitionKey !== partition ||
                !row.rowKey ||
                row.rowKey < start ||
                row.rowKey >= end ||
                !row.etag
            )
                throw new Error('Invalid live activity range.');
            rows.push({ ...row, rowKey: row.rowKey });
            if (rows.length === limit) return rows;
        }
    }
    return rows;
}

export async function transact(
    table: TableClient,
    actions: TransactionAction[],
    signal: AbortSignal,
) {
    const result = await table.submitTransaction(actions, {
        abortSignal: signal,
    });
    if (
        result.subResponses.length !== actions.length ||
        result.subResponses.some(({ status }) => status < 200 || status >= 300)
    )
        throw new Error('Incomplete live activity transaction.');
}
