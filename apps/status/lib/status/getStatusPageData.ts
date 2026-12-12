import 'server-only';
import { getChecklyData } from './checkly';
import { defaultServices } from './defaultServices';
import { connectTable, type Observation } from './observations';
import { snapshot, unknownService } from './snapshot';
import type { DefaultService, ServiceStatusItem } from './types';

function serviceResult(
    service: DefaultService,
    rows: Observation[],
): ServiceStatusItem {
    const latest = rows[0];
    if (!latest) return unknownService(service);
    const history = rows.map((row) => ({
        id: `${service.id}-${row.RowKey}`,
        responseTime: row.latencyMs,
        startedAt: row.observedAt,
        status: row.outcome,
    }));
    return {
        ...unknownService(service),
        checkId: service.id,
        checkType: 'API',
        hasErrors: false,
        hasFailures: latest.outcome === 'down',
        history,
        isDegraded: latest.outcome === 'degraded',
        lastCheckRunId: history[0].id,
        longestRun: latest.latencyMs,
        shortestRun: latest.latencyMs,
        status: latest.outcome,
        updatedAt: latest.observedAt,
    };
}

const readError = 'Podaci o provjerama trenutačno nisu dostupni.';

export async function readObservations(
    history: (service: string, now: number) => Promise<Observation[]>,
    now = Date.now(),
) {
    const results = await Promise.allSettled(
        defaultServices.map(async (service) =>
            serviceResult(service, await history(service.id, now)),
        ),
    );
    const services = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
    );
    return snapshot(services, {
        now,
        sourceError:
            services.length < defaultServices.length ? readError : null,
    });
}

export async function getStatusPageData() {
    // Temporary switch for parallel verification. Never mask a failed Azure read.
    if (!process.env.STATUS_SOURCE || process.env.STATUS_SOURCE === 'checkly')
        return getChecklyData();
    if (
        process.env.STATUS_SOURCE !== 'azure' ||
        !process.env.STATUS_AZURE_READER_ID ||
        !process.env.STATUS_AZURE_TENANT_ID
    )
        return snapshot([], { isConfigured: false });
    try {
        const table = await connectTable('reader');
        return await readObservations(table.history);
    } catch {
        return snapshot([], { sourceError: readError });
    }
}
