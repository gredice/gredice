'use client';

import {
    type FilterOption,
    TIME_FILTER_OPTIONS as timeOptions,
    TableFilter as UiTableFilter,
} from '@gredice/ui/TableFilter';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { filterQuery, readFilters } from './filterQuery';

export type { FilterOption };
export const TIME_FILTER_OPTIONS: FilterOption = {
    ...timeOptions,
    label: 'Razdoblje',
    activeLabel: null,
    options: timeOptions.options.map((option) => ({
        ...option,
        value: option.value || 'all',
    })),
};

export interface TableFilterProps {
    filters: FilterOption[];
    className?: string;
    defaultValues?: Record<string, string>;
    onFiltersChange?: (filters: Record<string, string>) => void;
}

export function TableFilter({
    filters,
    defaultValues = {},
    onFiltersChange,
    className,
}: TableFilterProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const currentFilters = readFilters(filters, defaultValues, searchParams);

    function update(changes: Record<string, string> | 'reset') {
        const params = filterQuery(searchParams.toString(), filters, changes);
        router.push(`${pathname}${params.size ? `?${params}` : ''}` as Route, {
            scroll: false,
        });
        onFiltersChange?.(readFilters(filters, defaultValues, params));
    }

    const choices = filters.map((filter) => {
        const value = currentFilters[filter.key];
        if (
            filter.key !== 'from' ||
            !value ||
            !/^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/.test(value)
        )
            return filter;
        const label = value
            .split('..')
            .map((date) => `${date.split('-').reverse().join('.')}.`)
            .join(' – ');
        return { ...filter, options: [{ value, label }, ...filter.options] };
    });

    return (
        <UiTableFilter
            filters={choices}
            currentFilters={currentFilters}
            onFilterChange={(key, value) => update({ [key]: value })}
            onApply={update}
            onClearAll={() =>
                update(Object.fromEntries(filters.map(({ key }) => [key, ''])))
            }
            onReset={
                Object.values(defaultValues).some(Boolean)
                    ? () => update('reset')
                    : undefined
            }
            className={className}
        />
    );
}
