'use client';

import { Add, Calendar, Close, Filter, LoaderSpinner } from '../icons';
import { cx } from '../utils';
import { FilterTrigger } from './FilterTrigger';
import { filterLabel, groupLabel } from './labels';
import {
    type FilterOption,
    isActive,
    isValidFilterValue,
    parseGroup,
    TIME_FILTER_OPTIONS as period,
} from './model';

export type { FilterChoice, FilterOption } from './model';

export const TIME_FILTER_OPTIONS: FilterOption = {
    ...period,
    icon: <Calendar className="size-4" />,
};

export interface TableFilterProps {
    filters: FilterOption[];
    currentFilters: Record<string, string>;
    onFilterChange: (key: string, value: string) => void;
    onClearAll: () => void;
    onReset?: () => void;
    onApply?: (values: Record<string, string>) => void;
    advanced?: boolean;
    pending?: boolean;
    resultCount?: number;
    className?: string;
}

export function TableFilter({
    filters,
    currentFilters,
    onFilterChange,
    onClearAll,
    onReset,
    onApply,
    advanced,
    pending,
    resultCount,
    className,
}: TableFilterProps) {
    const active = filters.filter((field) =>
        isActive(currentFilters[field.key]),
    );
    const chips = active.map((field) => {
        const value = currentFilters[field.key];
        return {
            key: field.key,
            name: field.activeLabel || field.label,
            icon: field.icon,
            label: filterLabel(field, value),
            valid: isValidFilterValue(field, value),
        };
    });
    if (advanced && currentFilters.rules) {
        const group = parseGroup(currentFilters.rules, filters);
        chips.push({
            key: 'rules',
            name: 'Grupa',
            icon: <Filter className="size-4" />,
            label: group ? groupLabel(group, filters) : 'Neispravni uvjeti',
            valid: !!group,
        });
    }
    function apply(changes: Record<string, string>) {
        if (onApply) onApply(changes);
        else
            for (const [key, value] of Object.entries(changes))
                onFilterChange(key, value);
    }
    const props = { filters, currentFilters, advanced, apply };
    const last = chips.at(-1);
    return (
        <div className={cx('min-w-0 flex-col gap-2', className)}>
            <div
                className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
                aria-busy={pending}
            >
                {chips.map(({ key, name, label, icon, valid }) => (
                    <div
                        key={key}
                        className={cx(
                            'inline-flex max-w-full items-stretch overflow-hidden rounded-lg border font-medium',
                            valid
                                ? 'border-primary/20 bg-primary/5 text-primary'
                                : 'border-destructive/50 text-destructive',
                        )}
                    >
                        <FilterTrigger
                            {...props}
                            initialKey={key}
                            trigger={
                                <button
                                    type="button"
                                    className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-l-lg px-2.5 text-left hover:bg-primary/10 focus-visible:outline-offset-[-2px]"
                                    aria-label={`Uredi filtar: ${name} ${label}`}
                                    title={`${name} · ${label}`}
                                >
                                    {icon}
                                    <span className="max-w-40 truncate text-xs opacity-80">
                                        {name}
                                    </span>
                                    <span className="max-w-60 truncate">
                                        {label}
                                    </span>
                                </button>
                            }
                        />
                        <button
                            type="button"
                            className="grid w-9 shrink-0 place-items-center rounded-r-lg hover:bg-primary/10 focus-visible:outline-offset-[-2px]"
                            aria-label={`Ukloni filtar: ${label} (${name})`}
                            onClick={() => onFilterChange(key, '')}
                        >
                            <Close className="size-4" />
                        </button>
                    </div>
                ))}
                <FilterTrigger
                    {...props}
                    trigger={
                        <button
                            type="button"
                            aria-label="Dodaj filtar"
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 font-medium hover:bg-muted"
                        >
                            <Add className="size-4" />
                            Filtar
                            {!!chips.length && (
                                <span className="ml-1 rounded bg-muted px-1.5 text-xs tabular-nums">
                                    {chips.length}
                                </span>
                            )}
                        </button>
                    }
                />
                {chips.length > 0 && (
                    <button
                        type="button"
                        className="min-h-9 px-1 text-xs text-muted-foreground hover:underline"
                        onClick={onClearAll}
                    >
                        Očisti filtre
                    </button>
                )}
                {onReset && (
                    <button
                        type="button"
                        className="min-h-9 px-1 text-xs text-muted-foreground hover:underline"
                        onClick={onReset}
                    >
                        Vrati zadano
                    </button>
                )}
                {pending && (
                    <LoaderSpinner
                        aria-label="Ažuriranje"
                        className="size-4 animate-spin"
                    />
                )}
            </div>
            {chips.some((chip) => !chip.valid) && (
                <p role="alert" className="text-sm text-destructive">
                    Neke vrijednosti više nisu dostupne. Uredite ili uklonite
                    označene filtre.
                </p>
            )}
            {resultCount !== undefined && (
                <span role="status" className="sr-only">
                    {!pending && `Broj rezultata: ${resultCount}`}
                </span>
            )}
            {resultCount === 0 && last && !pending && (
                <button
                    type="button"
                    className="self-start text-sm text-primary underline"
                    onClick={() => onFilterChange(last.key, '')}
                >
                    Proširi rezultate — ukloni{' '}
                    {last.name.toLocaleLowerCase('hr')}
                </button>
            )}
        </div>
    );
}
