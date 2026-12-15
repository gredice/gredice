import 'server-only';
import { statusStorageToken } from '../statusStorageToken';
import { historyLimit } from './snapshot';
import type { StatusLevel } from './types';

export const intervalMs = 30 * 60_000;
const retentionMs = 30 * 24 * 60 * 60_000;
const tableUrl =
    'https://gredicestatus.table.core.windows.net/ServiceObservations';

export type Observation = {
    PartitionKey: string;
    RowKey: string;
    scheduledAt: string;
    observedAt: string;
    outcome: Exclude<StatusLevel, 'unknown'>;
    latencyMs: number;
};

// Azure sorts keys ascending. Reverse time gives a bounded newest-first range
// and the unique key makes an interval immutable across overlapping runners.
export function rowKey(scheduled: number) {
    return String(9_999_999_999_999 - scheduled).padStart(13, '0');
}

function parseObservation(value: unknown, service: string): Observation {
    if (
        !value ||
        typeof value !== 'object' ||
        !('PartitionKey' in value) ||
        value.PartitionKey !== service ||
        !('RowKey' in value) ||
        typeof value.RowKey !== 'string' ||
        !('scheduledAt' in value) ||
        typeof value.scheduledAt !== 'string' ||
        !('observedAt' in value) ||
        typeof value.observedAt !== 'string' ||
        !('outcome' in value) ||
        !(
            value.outcome === 'operational' ||
            value.outcome === 'degraded' ||
            value.outcome === 'down'
        ) ||
        !('latencyMs' in value) ||
        typeof value.latencyMs !== 'number' ||
        !Number.isSafeInteger(value.latencyMs) ||
        value.latencyMs < 0
    )
        throw new Error('Invalid observation');
    const scheduled = Date.parse(value.scheduledAt);
    const observed = Date.parse(value.observedAt);
    if (
        scheduled % intervalMs !== 0 ||
        rowKey(scheduled) !== value.RowKey ||
        !Number.isFinite(observed) ||
        observed < scheduled ||
        observed >= scheduled + intervalMs ||
        new Date(scheduled).toISOString() !== value.scheduledAt ||
        new Date(observed).toISOString() !== value.observedAt
    )
        throw new Error('Invalid timestamps');
    return {
        PartitionKey: service,
        RowKey: value.RowKey,
        scheduledAt: value.scheduledAt,
        observedAt: value.observedAt,
        outcome: value.outcome,
        latencyMs: value.latencyMs,
    };
}

export async function connectTable(role: 'reader' | 'writer') {
    const client =
        role === 'reader'
            ? process.env.STATUS_AZURE_READER_ID?.trim()
            : process.env.STATUS_AZURE_WRITER_ID?.trim();
    return observationTable(await statusStorageToken(client));
}

export function observationTable(token: string) {
    async function request(
        path: string,
        method: 'GET' | 'POST' | 'DELETE',
        body?: Observation,
    ) {
        const response = await fetch(tableUrl + path, {
            method,
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json;odata=nometadata',
                'Content-Type': 'application/json',
                'x-ms-version': '2024-11-04',
                'x-ms-date': new Date().toUTCString(),
                ...(method === 'POST' && { Prefer: 'return-no-content' }),
                ...(method === 'DELETE' && { 'If-Match': '*' }),
            },
            body: body && JSON.stringify(body),
        });
        if (
            !response.ok &&
            !(method === 'POST' && response.status === 409) &&
            !(method === 'DELETE' && response.status === 404)
        ) {
            throw new Error('Observation storage unavailable');
        }
        return response;
    }

    async function query(service: string, boundary: string, expired: boolean) {
        const limit = expired ? 3 : historyLimit;
        const params = new URLSearchParams({
            $filter: `PartitionKey eq '${service}' and RowKey ${expired ? 'gt' : 'le'} '${boundary}'`,
            $top: String(limit),
            ...(expired && { $select: 'RowKey' }),
        });
        const response = await request(`()?${params}`, 'GET');
        const result: unknown = await response.json();
        if (
            !result ||
            typeof result !== 'object' ||
            !('value' in result) ||
            !Array.isArray(result.value) ||
            result.value.length > limit
        )
            throw new Error('Invalid table query');
        const rows: unknown[] = result.value;
        return rows;
    }

    return {
        async history(service: string, now: number) {
            const rows = await query(service, rowKey(now - retentionMs), false);
            return rows.map((row) => parseObservation(row, service));
        },
        async insert(observation: Observation) {
            const response = await request('', 'POST', observation);
            return response.status !== 409;
        },
        async prune(service: string, now: number) {
            const boundary = rowKey(now - retentionMs);
            const expired = await query(service, boundary, true);
            await Promise.all(
                expired.map(async (row) => {
                    if (
                        !row ||
                        typeof row !== 'object' ||
                        !('RowKey' in row) ||
                        typeof row.RowKey !== 'string' ||
                        !/^\d{13}$/.test(row.RowKey) ||
                        row.RowKey <= boundary
                    )
                        throw new Error('Unsafe retention key');
                    await request(
                        `(PartitionKey='${service}',RowKey='${row.RowKey}')`,
                        'DELETE',
                    );
                }),
            );
        },
    };
}
