import 'server-only';
import { defaultServices } from './defaultServices';
import {
    intervalMs,
    type Observation,
    type observationTable,
    rowKey,
} from './observations';
import type { DefaultService } from './types';

export async function probe(
    service: DefaultService,
    scheduled: number,
    http = fetch,
): Promise<Observation> {
    const expected = service.id === 'app' ? 401 : 200;
    const base = {
        PartitionKey: service.id,
        RowKey: rowKey(scheduled),
        scheduledAt: new Date(scheduled).toISOString(),
    };
    for (let attempt = 0; ; attempt++) {
        const start = performance.now();
        let matched = false;
        try {
            const response = await http(service.url, {
                method: 'GET',
                credentials: 'omit',
                redirect: 'follow',
                cache: 'no-store',
                headers: { 'User-Agent': 'Gredice availability monitor' },
                signal: AbortSignal.timeout(20_000),
            });
            matched = response.status === expected;
            void response.body?.cancel().catch(() => {});
        } catch {
            // HTTP, DNS, TLS and deadline failures have the same public outcome.
        }
        const latencyMs = Math.round(performance.now() - start);
        if (matched || attempt === 1) {
            return {
                ...base,
                observedAt: new Date().toISOString(),
                latencyMs,
                outcome: !matched
                    ? 'down'
                    : latencyMs > 5000
                      ? 'degraded'
                      : 'operational',
            };
        }
    }
}

export async function runProbes(
    table: Pick<ReturnType<typeof observationTable>, 'insert' | 'prune'>,
    now = Date.now(),
    check = probe,
) {
    const scheduled = now - (now % intervalMs);
    const results = await Promise.allSettled(
        defaultServices.map(async (service) => {
            const observation = await check(service, scheduled);
            if (Date.parse(observation.observedAt) >= scheduled + intervalMs)
                throw new Error('Missed interval');
            return table.insert(observation);
        }),
    );
    if (results.some((result) => result.status === 'rejected'))
        throw new Error('Incomplete interval');
    // Only durable results count. A failed HTTP check is still an observation.
    const scheduledAt = new Date(scheduled).toISOString();
    await table.insert({
        PartitionKey: 'heartbeat',
        RowKey: rowKey(scheduled),
        scheduledAt,
        observedAt: scheduledAt,
        outcome: 'operational',
        latencyMs: 0,
    });
    await Promise.all(
        [...defaultServices.map((service) => service.id), 'heartbeat'].map(
            (id) => table.prune(id, now),
        ),
    );
    return {
        scheduledAt,
        inserted: results.filter(
            (result) => result.status === 'fulfilled' && result.value,
        ).length,
    };
}
