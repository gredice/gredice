import { useId, useState } from 'react';
import { Button } from '../Button';
import { ComparisonEditor } from './ComparisonEditor';
import { DateRangeOption } from './DateRangeOption';
import { FilterSearch, searchMatcher } from './FilterSearch';
import {
    type FilterChoice,
    type FilterOption,
    isActive,
    parseSelection,
} from './model';
import { useFilterLookup } from './useFilterLookup';

export { FieldPicker } from './FieldPicker';

export function FilterEditor({
    field,
    value,
    onChange,
    onResolve,
}: {
    field: FilterOption;
    value: string;
    onChange: (value: string) => void;
    onResolve?: (choice: FilterChoice) => void;
}) {
    const name = useId();
    const [query, setQuery] = useState('');
    const remote = useFilterLookup(field.lookup, query.trim());
    const selection = parseSelection(value);
    // Keep an operator chosen before the first checkbox out of the committed URL.
    const [emptyExclusion, setEmptyExclusion] = useState(selection.excluded);
    const excluded = selection.values.length
        ? selection.excluded
        : emptyExclusion;

    if (field.kind === 'number' || field.kind === 'text') {
        return (
            <ComparisonEditor field={field} value={value} onChange={onChange} />
        );
    }

    const multi = field.kind === 'multi';
    const selected = new Set(multi ? selection.values : [value]);
    const atLimit = field.lookup && selected.size >= 50;
    const matches = searchMatcher(query);
    const showRange =
        field.kind === 'date' &&
        (!query || value.includes('..') || matches('Prilagođeno razdoblje'));
    const choices = field.lookup
        ? remote.choices
        : field.options.filter(
              (choice) =>
                  (!multi || isActive(choice.value)) &&
                  matches([choice.label, choice.value].join(' ')),
          );
    // Keep stale IDs removable and preserve selected labels during remote searches.
    const pinSelected = multi && Boolean(field.lookup || query.trim());
    const pinned: FilterChoice[] = [];
    if (multi) {
        for (const id of selected) {
            const option = field.options.find((item) => item.value === id);
            if (option && !pinSelected) continue;
            pinned.push(
                option ??
                    remote.choices.find((item) => item.value === id) ?? {
                        value: id,
                        label: `Nedostupno · ${id}`,
                    },
            );
        }
    }
    const visible = [
        ...pinned,
        ...choices.filter(
            (choice) => !pinSelected || !selected.has(choice.value),
        ),
    ];

    function update(values: string[], exclude: boolean) {
        setEmptyExclusion(exclude);
        onChange((values.length && exclude ? '!' : '') + values.join(','));
    }

    function toggle(choice: FilterChoice) {
        const id = choice.value;
        if (!multi) {
            onChange(id);
            return;
        }
        if (selected.has(id)) {
            selected.delete(id);
        } else {
            if (field.exclusive?.includes(id)) selected.clear();
            else {
                for (const other of field.exclusive ?? [])
                    selected.delete(other);
            }
            selected.add(id);
            if (field.lookup) onResolve?.(choice);
        }
        update([...selected], excluded);
    }

    return (
        <div className="space-y-2 text-sm">
            {multi && field.exclude !== false && (
                <select
                    aria-label="Uvjet"
                    value={excluded ? 'out' : 'in'}
                    className="h-10 w-full rounded-md border border-input bg-field px-2 text-sm focus-visible:outline-ring md:h-9"
                    onChange={(event) => {
                        const exclude = event.target.value === 'out';
                        if (selected.size) update([...selected], exclude);
                        else setEmptyExclusion(exclude);
                    }}
                >
                    <option value="in">Jedan od odabranih</option>
                    <option value="out">Nijedan od odabranih</option>
                </select>
            )}
            {(field.lookup || field.options.length > 6) && (
                <FilterSearch
                    label="Pretraži vrijednosti"
                    value={query}
                    onChange={setQuery}
                />
            )}
            {atLimit && (
                <p role="status" className="text-xs text-muted-foreground">
                    Možete odabrati najviše 50 vrijednosti.
                </p>
            )}
            <fieldset
                aria-label={field.label}
                className="max-h-[45dvh] min-w-0 overflow-y-auto overscroll-contain"
            >
                {showRange && (
                    <DateRangeOption
                        name={name}
                        value={value}
                        onChange={onChange}
                    />
                )}
                {visible.map((choice) => (
                    <label
                        key={choice.value}
                        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent has-checked:bg-primary/5 has-disabled:cursor-default has-disabled:opacity-50 md:min-h-9"
                    >
                        <input
                            type={multi ? 'checkbox' : 'radio'}
                            className="size-4 shrink-0 accent-primary"
                            name={name}
                            value={choice.value}
                            aria-label={choice.label}
                            aria-description={
                                choice.count === undefined
                                    ? undefined
                                    : `Broj rezultata ${choice.count}`
                            }
                            checked={selected.has(choice.value)}
                            disabled={atLimit && !selected.has(choice.value)}
                            onChange={() => toggle(choice)}
                        />
                        {choice.icon}
                        <span className="min-w-0 flex-1 wrap-anywhere">
                            {choice.label}
                        </span>
                        {choice.count !== undefined && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {choice.count}
                            </span>
                        )}
                    </label>
                ))}
                {remote.failed ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2">
                        <p role="alert">Dohvat nije uspio.</p>
                        <Button
                            type="button"
                            size="sm"
                            variant="outlined"
                            onClick={remote.retry}
                        >
                            Pokušaj ponovno
                        </Button>
                    </div>
                ) : remote.loading || (!choices.length && !showRange) ? (
                    <p
                        role="status"
                        className="p-3 text-center text-muted-foreground"
                    >
                        {remote.loading
                            ? 'Tražim…'
                            : pinned.length
                              ? 'Nema dodatnih rezultata.'
                              : 'Nema rezultata.'}
                    </p>
                ) : null}
            </fieldset>
        </div>
    );
}
