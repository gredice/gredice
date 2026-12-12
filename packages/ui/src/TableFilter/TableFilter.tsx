'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { Calendar, Close, Filter } from '../icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../Menu';
import { Modal } from '../Modal';
import { Row } from '../Row';

export interface FilterOption {
    key: string;
    label: string;
    activeLabel?: string | null;
    icon?: ReactNode;
    options: Array<{
        value: string;
        label: string;
        icon?: ReactNode;
    }>;
}

export interface TableFilterProps {
    filters: FilterOption[];
    currentFilters: Record<string, string>;
    onFilterChange: (key: string, value: string) => void;
    onClearAll: () => void;
    onReset?: () => void;
    onApply?: (values: Record<string, string>) => void;
    className?: string;
}

export const TIME_FILTER_OPTIONS: FilterOption = {
    key: 'from',
    label: 'Vremenski period',
    icon: <Calendar className="size-4" />,
    options: [
        { value: '', label: 'Sve vrijeme' },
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

export function TableFilter({
    filters,
    currentFilters,
    onFilterChange,
    onClearAll,
    onReset,
    onApply,
    className,
}: TableFilterProps) {
    const [open, setOpen] = useState(false);
    const activeFilterCount = Object.values(currentFilters).filter(
        (value) => value && value !== 'all',
    ).length;
    const label = (
        <>
            Filtri
            {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-muted px-2 text-xs">
                    {activeFilterCount}
                </span>
            )}
        </>
    );
    return (
        <div className={className}>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
                {onApply && (
                    <Modal
                        title="Filtri"
                        open={open}
                        onOpenChange={setOpen}
                        trigger={
                            <Button
                                variant="outlined"
                                className="rounded-full md:hidden"
                                startDecorator={<Filter className="size-4" />}
                            >
                                {label}
                            </Button>
                        }
                    >
                        <form
                            className="space-y-4"
                            onSubmit={(event) => {
                                event.preventDefault();
                                const form = new FormData(event.currentTarget);
                                onApply(
                                    Object.fromEntries(
                                        filters.map(({ key }) => [
                                            key,
                                            String(form.get(key) ?? ''),
                                        ]),
                                    ),
                                );
                                setOpen(false);
                            }}
                        >
                            <h2 className="font-semibold">Filtri</h2>
                            {filters.map((filter) => (
                                <label
                                    key={filter.key}
                                    className="block space-y-1 text-sm"
                                >
                                    <span>{filter.label}</span>
                                    <select
                                        name={filter.key}
                                        className="h-11 w-full rounded-md border bg-background px-2"
                                        defaultValue={
                                            currentFilters[filter.key] ?? ''
                                        }
                                    >
                                        {filter.options.map((option) => (
                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            ))}
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="plain"
                                    onClick={() => {
                                        onClearAll();
                                        setOpen(false);
                                    }}
                                >
                                    Očisti filtre
                                </Button>
                                {onReset && (
                                    <Button
                                        type="button"
                                        variant="plain"
                                        onClick={() => {
                                            onReset();
                                            setOpen(false);
                                        }}
                                    >
                                        Vrati zadano
                                    </Button>
                                )}
                            </div>
                            <Button type="submit" className="w-full">
                                Primijeni filtre
                            </Button>
                        </form>
                    </Modal>
                )}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="outlined"
                            size="sm"
                            startDecorator={
                                <Filter className="size-4 shrink-0" />
                            }
                            className={
                                onApply
                                    ? 'hidden rounded-full md:inline-flex'
                                    : 'rounded-full'
                            }
                        >
                            {label}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-64">
                        <DropdownMenuLabel>Filtriraj po</DropdownMenuLabel>
                        <DropdownMenuSeparator />

                        {filters.map((filter, filterIndex) => (
                            <div key={filter.key}>
                                <DropdownMenuLabel className="text-xs text-muted-foreground px-3 py-1 flex items-center gap-2">
                                    {filter.icon}
                                    {filter.label}
                                </DropdownMenuLabel>
                                {filter.options.map((option) => (
                                    <DropdownMenuItem
                                        key={`${filter.key}-${option.value}`}
                                        onClick={() =>
                                            onFilterChange(
                                                filter.key,
                                                option.value,
                                            )
                                        }
                                        className="justify-between cursor-pointer pl-6"
                                    >
                                        <Row
                                            spacing={4}
                                            className="items-center"
                                        >
                                            {option.icon}
                                            <span>{option.label}</span>
                                        </Row>
                                        {currentFilters[filter.key] ===
                                            option.value && (
                                            <div className="w-2 h-2 bg-primary rounded-full" />
                                        )}
                                    </DropdownMenuItem>
                                ))}
                                {filterIndex < filters.length - 1 && (
                                    <DropdownMenuSeparator />
                                )}
                            </div>
                        ))}

                        {activeFilterCount > 0 && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={onClearAll}
                                    className="text-destructive cursor-pointer"
                                >
                                    <Close className="size-4 mr-2" />
                                    Očisti filtre
                                </DropdownMenuItem>
                            </>
                        )}
                        {onReset && (
                            <DropdownMenuItem onClick={onReset}>
                                Vrati zadano
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>

                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:w-auto">
                    {Object.entries(currentFilters).map(([key, value]) => {
                        const filter = filters.find((f) => f.key === key);
                        if (!filter) return null;
                        const optionLabel =
                            filter.options.find(
                                (option) => option.value === value,
                            )?.label ?? value;
                        const activeLabel =
                            filter.activeLabel === undefined
                                ? filter.label
                                : filter.activeLabel;

                        return (
                            <Chip
                                key={key}
                                color="neutral"
                                size="sm"
                                className="min-h-9 max-w-full whitespace-normal text-left md:min-h-7"
                                aria-label={
                                    value === 'all'
                                        ? undefined
                                        : `Ukloni filtar: ${optionLabel}`
                                }
                                onClick={
                                    value === 'all'
                                        ? undefined
                                        : () => onFilterChange(key, '')
                                }
                            >
                                <Row spacing={2} className="items-center">
                                    {filter.icon}
                                    <span>
                                        {activeLabel
                                            ? `${activeLabel}: `
                                            : null}
                                        {optionLabel}
                                    </span>
                                    {value !== 'all' && (
                                        <Close className="size-3 shrink-0" />
                                    )}
                                </Row>
                            </Chip>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
