import { defaultServices } from './defaultServices';
import type { ServiceStatusItem, StatusLevel, StatusPageData } from './types';

export const freshnessMs = 45 * 60_000;
export const historyLimit = 24;

export function unknownService(
    service: (typeof defaultServices)[number],
): ServiceStatusItem {
    return {
        checkId: null,
        checkType: null,
        hasErrors: null,
        hasFailures: null,
        history: [],
        id: service.id,
        isDegraded: null,
        lastCheckRunId: null,
        lastRunLocation: null,
        longestRun: null,
        name: service.name,
        shortestRun: null,
        sslDaysRemaining: null,
        status: 'unknown',
        updatedAt: null,
        url: service.url,
    };
}

function overall(services: ServiceStatusItem[]): StatusLevel {
    if (services.some((service) => service.status === 'down')) return 'down';
    if (services.some((service) => service.status === 'degraded'))
        return 'degraded';
    if (services.some((service) => service.status === 'unknown'))
        return 'unknown';
    return 'operational';
}

export function snapshot(
    results: ServiceStatusItem[],
    {
        isConfigured = true,
        sourceError = null,
        statusTag = 'gredice-status',
        now = Date.now(),
    }: {
        isConfigured?: boolean;
        sourceError?: string | null;
        statusTag?: string;
        now?: number;
    } = {},
): StatusPageData {
    let latest = 0;
    const services = defaultServices.map((service) => {
        const result = results.find((item) => item.id === service.id);
        if (!result?.updatedAt) return unknownService(service);
        const observed = Date.parse(result.updatedAt);
        if (!Number.isFinite(observed) || observed > now)
            return unknownService(service);
        latest = Math.max(latest, observed);
        if (now - observed <= freshnessMs) return result;
        return {
            ...result,
            status: 'unknown',
            hasFailures: null,
            hasErrors: null,
            isDegraded: null,
        } satisfies ServiceStatusItem;
    });
    const overallStatus = overall(services);
    return {
        isConfigured,
        overallStatus,
        services,
        sourceError:
            sourceError ??
            (isConfigured &&
            services.some((service) => service.status === 'unknown')
                ? 'Za neke usluge nema novijih podataka o dostupnosti. Zadnja provjera nedostaje ili je starija od 45 minuta.'
                : null),
        statusTag,
        updatedAt: latest ? new Date(latest).toISOString() : '',
    };
}
