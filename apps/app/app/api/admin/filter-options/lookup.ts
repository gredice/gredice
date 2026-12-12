import type { AdminFilterSource } from '@gredice/storage';

export function lookupAdminFilterOptions(source: AdminFilterSource) {
    return async (query: string, signal: AbortSignal) => {
        const params = new URLSearchParams({ source, q: query });
        const response = await fetch(`/api/admin/filter-options?${params}`, {
            cache: 'no-store',
            signal,
        });
        if (!response.ok) throw new Error('Dohvat vrijednosti nije uspio.');
        const options: { value: string; label: string }[] =
            await response.json();
        return options;
    };
}
