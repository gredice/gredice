'use client';

import {
    type FilterOption,
    TIME_FILTER_OPTIONS,
    TableFilter as UiTableFilter,
} from '@gredice/ui/TableFilter';
import { isValidFilterValue, parseGroup } from '@gredice/ui/TableFilter/model';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { FilterViews } from './FilterViews';
import {
    applyView,
    type FilterView,
    filterQuery,
    normalizeLegacyDate,
    readFilters,
    sameValues,
    viewValues,
} from './filterQuery';

export { type FilterOption, TIME_FILTER_OPTIONS };

export interface TableFilterProps {
    filters: FilterOption[];
    className?: string;
    defaultValues?: Record<string, string>;
    onFiltersChange?: (filters: Record<string, string>) => void;
    presets?: FilterView[];
    advanced?: boolean;
    legacyDate?: boolean;
    resultCount?: number;
}

export function TableFilter({
    filters,
    defaultValues = {},
    onFiltersChange,
    className,
    presets = [],
    advanced,
    legacyDate,
    resultCount,
}: TableFilterProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const [pending, startTransition] = useTransition();
    const [retry, setRetry] = useState<URLSearchParams>();
    const raw = new URLSearchParams(searchParams.toString());
    const params = legacyDate ? normalizeLegacyDate(raw) : raw;
    const fields: FilterOption[] = advanced
        ? [...filters, { key: 'rules', label: 'Grupa', options: [] }]
        : filters;
    const currentFilters = readFilters(fields, defaultValues, params);
    const defaults = readFilters(fields, defaultValues, new URLSearchParams());

    function navigate(next: URLSearchParams) {
        setRetry(undefined);
        startTransition(() => {
            try {
                router.push(
                    `${pathname}${next.size ? `?${next}` : ''}` as Route,
                    { scroll: false },
                );
                onFiltersChange?.(readFilters(fields, defaultValues, next));
            } catch {
                setRetry(next);
            }
        });
    }
    function update(changes: Record<string, string> | 'reset') {
        navigate(filterQuery(params.toString(), fields, changes));
    }
    const canSave =
        filters.every((field) =>
            isValidFilterValue(field, currentFilters[field.key] ?? ''),
        ) &&
        (!currentFilters.rules || !!parseGroup(currentFilters.rules, filters));
    return (
        <div className={`min-w-0 flex-col gap-1 ${className ?? 'flex'}`}>
            <FilterViews
                key={pathname}
                path={pathname}
                values={viewValues(params, fields, defaultValues)}
                canSave={canSave}
                presets={presets.map((view) => ({
                    ...view,
                    values: { ...defaults, ...view.values },
                }))}
                onSelect={(view) => {
                    const next = applyView(params, fields, view);
                    if (
                        !next ||
                        filters.some(
                            (field) =>
                                !field.lookup &&
                                !isValidFilterValue(
                                    field,
                                    view.values[field.key] ?? '',
                                ),
                        ) ||
                        (view.values.rules &&
                            !parseGroup(view.values.rules, filters))
                    )
                        return false;
                    navigate(next);
                    return true;
                }}
            />
            <UiTableFilter
                filters={filters}
                currentFilters={currentFilters}
                onFilterChange={(key, value) => update({ [key]: value })}
                onApply={update}
                onClearAll={() =>
                    update(
                        Object.fromEntries(fields.map(({ key }) => [key, ''])),
                    )
                }
                onReset={
                    !sameValues(defaults, currentFilters)
                        ? () => update('reset')
                        : undefined
                }
                pending={pending}
                resultCount={resultCount}
                advanced={advanced}
                className="flex"
            />
            {retry && (
                <button
                    type="button"
                    className="text-sm text-destructive underline"
                    onClick={() => navigate(retry)}
                >
                    Ažuriranje nije uspjelo. Pokušaj ponovno
                </button>
            )}
        </div>
    );
}
