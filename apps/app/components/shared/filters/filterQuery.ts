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
