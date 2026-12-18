import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { Close, Filter, Search } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { type ReactNode, useState } from 'react';

type FilterGroup = {
    key: string;
    label: string;
    options: { value: string; label: string }[];
};

export function PlannerToolbar({
    searchLabel,
    query,
    onQuery,
    filters,
    groups,
    onFilters,
    count,
    filterIconOnly,
    children,
    actions,
}: {
    searchLabel: string;
    query: string;
    onQuery: (query: string) => void;
    filters: Record<string, string>;
    groups: FilterGroup[];
    onFilters: (filters: Record<string, string>) => void;
    count?: string;
    filterIconOnly?: boolean;
    children: ReactNode;
    actions?: ReactNode;
}) {
    const [expanded, setExpanded] = useState(false);
    const [sheet, setSheet] = useState(false);
    const active = groups.filter(({ key }) => filters[key]);
    const choices = (
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
            {groups.map(({ key, label, options }) => (
                <SelectItems
                    key={key}
                    label={label}
                    value={filters[key] ?? ''}
                    items={[{ value: '', label: 'Sve' }, ...options]}
                    onValueChange={(value) =>
                        onFilters({ ...filters, [key]: value })
                    }
                />
            ))}
        </div>
    );
    const FilterButton = filterIconOnly ? IconButton : Button;
    const filterLabel = active.length ? `Filtri · ${active.length}` : 'Filtri';
    function clear() {
        onQuery('');
        onFilters({});
    }
    return (
        <div className="space-y-2 bg-background">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
                {children}
                {count && (
                    <span
                        className="text-xs tabular-nums text-muted-foreground"
                        aria-live="polite"
                    >
                        {count}
                    </span>
                )}
                <div className="flex flex-1 items-center gap-1 basis-52">
                    <div className="ml-auto min-w-0 flex-1 max-w-64 @max-lg/planner:max-w-none">
                        <Input
                            type="search"
                            aria-label={searchLabel}
                            placeholder={searchLabel}
                            fullWidth
                            className="h-9 max-md:h-11 max-md:[&_input]:text-base"
                            value={query}
                            onChange={(event) => onQuery(event.target.value)}
                            startDecorator={
                                <Search className="ml-3 size-4 shrink-0" />
                            }
                        />
                    </div>
                    <FilterButton
                        type="button"
                        aria-label={filterLabel}
                        title={filterIconOnly ? filterLabel : undefined}
                        className="hidden md:inline-flex"
                        size="sm"
                        variant={expanded ? 'soft' : 'outlined'}
                        aria-expanded={expanded}
                        onClick={() => setExpanded(!expanded)}
                    >
                        <Filter aria-hidden className="size-4" />
                        {!filterIconOnly && filterLabel}
                    </FilterButton>
                    <FilterButton
                        type="button"
                        aria-label={filterLabel}
                        title={filterIconOnly ? filterLabel : undefined}
                        className="md:hidden"
                        size="lg"
                        variant="outlined"
                        aria-haspopup="dialog"
                        onClick={() => setSheet(true)}
                    >
                        <Filter aria-hidden className="size-4" />
                        {!filterIconOnly && filterLabel}
                    </FilterButton>
                </div>
                {actions}
            </div>
            {expanded && <div className="hidden md:block">{choices}</div>}
            {(active.length > 0 || query) && (
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                    {active.map(({ key, label, options }) => (
                        <Button
                            key={key}
                            size="xs"
                            variant="soft"
                            className="max-w-full max-md:min-h-10"
                            onClick={() => onFilters({ ...filters, [key]: '' })}
                            aria-label={`Ukloni filtar · ${label}`}
                            endDecorator={<Close className="size-3 shrink-0" />}
                        >
                            <span className="truncate">
                                {label} ·{' '}
                                {options.find((o) => o.value === filters[key])
                                    ?.label ?? filters[key]}
                            </span>
                        </Button>
                    ))}
                    <Button size="sm" variant="link" onClick={clear}>
                        Očisti filtre
                    </Button>
                </div>
            )}
            <Modal
                open={sheet}
                onOpenChange={setSheet}
                title="Filtri"
                className="ph-no-capture"
            >
                <div className="space-y-4">
                    <h2 className="font-semibold">Filtri</h2>
                    {choices}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button variant="link" onClick={clear}>
                            Očisti filtre
                        </Button>
                        <Button onClick={() => setSheet(false)}>
                            Prikaži{count && ` · ${count}`}
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
