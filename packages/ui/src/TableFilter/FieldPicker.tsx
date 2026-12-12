import { useState } from 'react';
import { Check, Navigate } from '../icons';
import { FilterSearch, searchMatcher } from './FilterSearch';
import { type FilterOption, isActive } from './model';

export function FieldPicker({
    filters,
    values,
    onSelect,
}: {
    filters: FilterOption[];
    values: Record<string, string>;
    onSelect: (key: string) => void;
}) {
    const [query, setQuery] = useState('');
    const matches = searchMatcher(query);
    const visible = filters.filter(
        ({ key, label, hidden }) =>
            (!hidden || isActive(values[key])) && matches(label),
    );

    return (
        <div className="space-y-2">
            <FilterSearch
                label="Pretraži svojstva"
                value={query}
                onChange={setQuery}
            />
            <div className="max-h-[45dvh] overflow-y-auto overscroll-contain text-sm">
                {visible.map(({ key, label, icon }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={isActive(values[key])}
                        className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9"
                        onClick={() => onSelect(key)}
                    >
                        {icon}
                        <span className="min-w-0 flex-1 wrap-anywhere">
                            {label}
                        </span>
                        {isActive(values[key]) ? (
                            <Check
                                aria-hidden
                                className="size-4 text-primary"
                            />
                        ) : (
                            <Navigate
                                aria-hidden
                                className="size-4 text-muted-foreground"
                            />
                        )}
                    </button>
                ))}
                {!visible.length && (
                    <p
                        role="status"
                        className="p-3 text-center text-muted-foreground"
                    >
                        Nema takvog svojstva.
                    </p>
                )}
            </div>
        </div>
    );
}
