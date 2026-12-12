import type { Route } from 'next';

export type ListSearchParams = Record<string, string | string[] | undefined>;

export function listValue(value: string | string[] | undefined) {
    return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function listPage(params: ListSearchParams) {
    const page = Number(listValue(params.page));
    return Number.isSafeInteger(page) && page > 0 && page <= 2147483647
        ? page
        : 1;
}

// Only forward the list's own filters, never a caller-provided return URL.
export function listHref(
    path: Route,
    filters: Record<string, string | number>,
) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value && !(key === 'page' && value === 1)) {
            params.set(key, String(value));
        }
    }
    return params.size ? (`${path}?${params}` as Route) : path;
}
