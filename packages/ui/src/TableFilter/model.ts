import type { ReactNode } from 'react';

export type FilterChoice = {
    value: string;
    label: string;
    icon?: ReactNode;
    count?: number;
};

export interface FilterOption {
    key: string;
    label: string;
    activeLabel?: string | null;
    icon?: ReactNode;
    options: FilterChoice[];
    kind?: 'multi' | 'date' | 'number' | 'text';
    lookup?: (query: string, signal: AbortSignal) => Promise<FilterChoice[]>;
    exclusive?: string[];
    exclude?: boolean;
    allowEmpty?: boolean;
    unit?: string;
    hidden?: boolean;
}

export const TIME_FILTER_OPTIONS: FilterOption = {
    key: 'from',
    kind: 'date',
    label: 'Razdoblje',
    options: [
        { value: 'all', label: 'Sve vrijeme' },
        { value: 'today', label: 'Danas' },
        { value: 'yesterday', label: 'Jučer' },
        { value: 'last-7-days', label: 'Zadnjih 7 dana' },
        { value: 'last-14-days', label: 'Zadnjih 14 dana' },
        { value: 'last-30-days', label: 'Zadnjih 30 dana' },
        { value: 'last-90-days', label: 'Zadnjih 90 dana' },
        { value: 'this-month', label: 'Ovaj mjesec' },
        { value: 'last-month', label: 'Prošli mjesec' },
        { value: 'this-year', label: 'Ova godina' },
        { value: 'last-year', label: 'Prošla godina' },
    ],
};

export const isActive = (value?: string): value is string =>
    !!value && value !== 'all';

export function parseSelection(value?: string) {
    const excluded = value?.startsWith('!') ?? false;
    const ids = excluded ? value?.slice(1) : value;
    return {
        excluded,
        values: isActive(ids)
            ? [...new Set(ids.split(',').filter(Boolean))]
            : [],
    };
}

function isDay(day: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    if (day < '0100-01-01' || day >= '9999-12-31') return false;
    const date = new Date(day);
    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === day
    );
}

function validNumber(value: string) {
    return (
        /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) &&
        Number.isFinite(Number(value))
    );
}

function numericRange(value: string) {
    const [operator, first, last, ...extra] = value.split(':');
    if (!first || !validNumber(first) || extra.length) return null;
    if (operator === 'between' && last && validNumber(last) && +first <= +last)
        return [+first, +last];
    if (last !== undefined) return null;
    if (operator === 'gte') return [+first, Infinity];
    if (operator === 'lte') return [-Infinity, +first];
    return null;
}

export function normalizeFilterText(text: string) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('đ', 'd')
        .trim();
}

export function matchesScalar(
    value: string | number | null | undefined,
    condition: string,
) {
    if (condition === 'empty')
        return value == null || String(value).trim() === '';
    if (typeof value === 'number') {
        const range = numericRange(condition);
        return !!range && value >= range[0] && value <= range[1];
    }
    if (typeof value !== 'string') return false;
    const query = normalizeFilterText(
        condition.slice(condition.indexOf(':') + 1),
    );
    if (!query || query.length > 200) return false;
    if (condition.startsWith('eq:'))
        return normalizeFilterText(value) === query;
    return (
        condition.startsWith('contains:') &&
        normalizeFilterText(value).includes(query)
    );
}

export function isValidFilterValue(field: FilterOption, value: string) {
    if (!isActive(value)) return true;
    if (field.kind === 'number') return !!numericRange(value);
    if (field.kind === 'text')
        return value === 'empty'
            ? !!field.allowEmpty
            : /^(contains|eq):/.test(value) &&
                  value.slice(value.indexOf(':') + 1).length <= 200 &&
                  !!value.slice(value.indexOf(':') + 1).trim();
    if (field.kind === 'date' && value.includes('..')) {
        const [start, end, ...extra] = value.split('..');
        return (
            !!start &&
            !!end &&
            !extra.length &&
            isDay(start) &&
            isDay(end) &&
            start <= end
        );
    }
    if (field.kind === 'multi') {
        const { values, excluded } = parseSelection(value);
        return (
            !(excluded && field.exclude === false) &&
            values.length > 0 &&
            (!field.lookup || values.length <= 50) &&
            values.join(',') === (excluded ? value.slice(1) : value) &&
            values.every(
                (id) =>
                    isActive(id) &&
                    (values.length === 1 || !field.exclusive?.includes(id)) &&
                    field.options.some((o) => o.value === id),
            )
        );
    }
    return field.options.some((option) => option.value === value);
}

export type FilterRule = { key: string; value: string };
export type FilterGroup = {
    join: 'and' | 'or';
    rules: (FilterGroup | FilterRule)[];
};
export const maxGroupDepth = 3;
export const maxRuleCount = 12;

/** Reject the entire expression if any branch is unsupported. Dropping a single AND clause can expand a bulk action. */
export function parseGroup(
    raw: string,
    fields: FilterOption[],
): FilterGroup | null {
    let count = 0;
    function valid(
        input: unknown,
        depth: number,
    ): input is FilterGroup | FilterRule {
        if (
            !input ||
            typeof input !== 'object' ||
            Array.isArray(input) ||
            Object.keys(input).length !== 2
        )
            return false;
        if ('rules' in input) {
            return (
                depth <= maxGroupDepth &&
                'join' in input &&
                (input.join === 'and' || input.join === 'or') &&
                Array.isArray(input.rules) &&
                input.rules.length > 0 &&
                input.rules.every((item) => valid(item, depth + 1))
            );
        }
        if (
            !('key' in input) ||
            !('value' in input) ||
            typeof input.value !== 'string' ||
            !isActive(input.value) ||
            ++count > maxRuleCount
        )
            return false;
        const field = fields.find(
            (field) =>
                field.key === input.key && !field.hidden && !field.lookup,
        );
        return !!field && isValidFilterValue(field, input.value);
    }
    if (!raw || raw.length > 4096) return null;
    try {
        const input: unknown = JSON.parse(raw);
        return valid(input, 1) && 'rules' in input ? input : null;
    } catch {
        return null;
    }
}

export function matchesGroup(
    group: FilterGroup,
    test: (key: string, value: string) => boolean,
): boolean {
    const matches = (rule: FilterGroup | FilterRule): boolean =>
        'rules' in rule ? matchesGroup(rule, test) : test(rule.key, rule.value);
    return group.join === 'and'
        ? group.rules.every(matches)
        : group.rules.some(matches);
}
