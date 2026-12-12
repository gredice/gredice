import type { FilterOption } from '@gredice/ui/TableFilter';

type Values = Record<string, string>;

export function readFilters(
    filters: FilterOption[],
    defaults: Values,
    params: Pick<URLSearchParams, 'get'>,
) {
    const values: Values = {};
    for (const { key, options } of filters) {
        const value =
            params.get(key) ||
            defaults[key] ||
            (options.some((option) => option.value === 'all') ? 'all' : '');
        if (value) values[key] = value;
    }
    return values;
}

/** Missing keys inherit defaults. Preserve explicit 'all' and unrelated URL state. */
export function filterQuery(
    search: string,
    filters: FilterOption[],
    changes: Values | 'reset',
) {
    const params = new URLSearchParams(search);
    for (const { key, options } of filters) {
        if (changes === 'reset') {
            params.delete(key);
            continue;
        }
        if (!Object.hasOwn(changes, key)) continue;
        const value =
            changes[key] ||
            (options.some((option) => option.value === 'all') ? 'all' : '');
        if (value) params.set(key, value);
        else params.delete(key);
    }
    params.delete('page');
    params.delete('cursor');
    return params;
}

/** In old links 'from' refers to the slot, falling back to creation date. */
export function normalizeLegacyDate(params: URLSearchParams) {
    const next = new URLSearchParams(params);
    if (next.get('date') === 'slot') {
        next.set('legacySlot', next.get('from') || 'last-30-days');
        next.set('from', 'all');
        next.delete('date');
    }
    return next;
}

export type FilterView = { name: string; values: Values; id?: string };

const ordering = ['sort', 'direction'];
const searchKeys = ['q', 'triggerEventType'];

export function viewValues(
    params: URLSearchParams,
    fields: FilterOption[],
    defaults: Values,
    includeSearch = true,
) {
    const values = readFilters(fields, defaults, params);
    for (const key of [...ordering, ...(includeSearch ? searchKeys : [])]) {
        const value = params.get(key);
        if (value) values[key] = value;
    }
    return values;
}

/** Replace only list-owned keys. Never replay a URL or arbitrary parameters from storage. */
export function applyView(
    params: URLSearchParams,
    fields: FilterOption[],
    view: FilterView,
) {
    const next = filterQuery(params.toString(), fields, 'reset');
    for (const key of [...ordering, ...searchKeys]) next.delete(key);
    const keys = new Set([
        ...ordering,
        ...searchKeys,
        ...fields.map((field) => field.key),
    ]);
    for (const [key, value] of Object.entries(view.values)) {
        if (!keys.has(key)) return null;
        if (value) next.set(key, value);
    }
    return next;
}

export function sameValues(left: Values, right: Values) {
    return (
        Object.keys(left).length === Object.keys(right).length &&
        Object.entries(left).every(([key, value]) => right[key] === value)
    );
}
