import { useEffect, useRef, useState } from 'react';
import { Button } from '../Button';
import { Left } from '../icons';
import { FieldPicker, FilterEditor } from './FilterEditor';
import { GroupEditor } from './GroupEditor';
import {
    type FilterChoice,
    type FilterGroup,
    type FilterOption,
    isActive,
    isValidFilterValue,
    maxRuleCount,
    parseGroup,
} from './model';

function countRules(group: FilterGroup): number {
    return group.rules.reduce(
        (sum, rule) => sum + ('rules' in rule ? countRules(rule) : 1),
        0,
    );
}

export function FilterPanel({
    filters,
    currentFilters,
    initialKey,
    advanced,
    apply,
    cancel,
}: {
    filters: FilterOption[];
    currentFilters: Record<string, string>;
    initialKey?: string;
    advanced?: boolean;
    apply: (changes: Record<string, string>) => void;
    cancel: () => void;
}) {
    const [key, setKey] = useState(initialKey);
    const [changes, setChanges] = useState<Record<string, string>>({});
    const [choices, setChoices] = useState<Record<string, FilterChoice[]>>({});
    const [group, setGroup] = useState<FilterGroup>(
        () =>
            parseGroup(currentFilters.rules, filters) ?? {
                join: 'and',
                rules: [{ key: '', value: '' }],
            },
    );
    const updated = { ...currentFilters, ...changes };
    const fields = filters.map((field) => {
        const omitCounts =
            key === 'rules' ||
            Object.keys(changes).some((changed) => changed !== field.key);
        const options = omitCounts
            ? field.options.map(({ count, ...option }) => option)
            : field.options;
        return {
            ...field,
            options: choices[field.key]
                ? [...options, ...choices[field.key]]
                : options,
        };
    });
    const field = fields.find((field) => field.key === key);
    const grouping = advanced && key === 'rules';
    const invalid = fields.some(
        (option) =>
            Object.hasOwn(changes, option.key) &&
            !isValidFilterValue(option, changes[option.key]),
    );
    const invalidGroup =
        (grouping || changes.rules !== undefined) &&
        !parseGroup(changes.rules ?? currentFilters.rules, fields);
    const content = useRef<HTMLDivElement>(null);
    const lastKey = useRef(initialKey);
    useEffect(() => {
        if (lastKey.current === key) return;
        lastKey.current = key;
        if (!window.matchMedia('(pointer: coarse)').matches) {
            content.current
                ?.querySelector<HTMLElement>(
                    'input:checked, select, input:not([disabled]), button',
                )
                ?.focus();
        }
    }, [key]);
    return (
        <div className="flex max-h-[75dvh] flex-col gap-3 text-sm">
            {key && (
                <div className="flex min-w-0 shrink-0 items-center gap-2">
                    <button
                        type="button"
                        className="flex shrink-0 items-center gap-1 rounded px-1 py-2 text-muted-foreground hover:bg-muted"
                        onClick={() => setKey(undefined)}
                    >
                        <Left className="size-4" />
                        Svojstva
                    </button>
                    <strong className="truncate">
                        {field?.label ?? 'Napredni filtar'}
                    </strong>
                </div>
            )}
            <div
                key={key}
                ref={content}
                className="min-h-0 overflow-y-auto overscroll-contain px-1 py-1"
            >
                {grouping ? (
                    <>
                        <p className="mb-3 text-xs text-muted-foreground">
                            Grupa se primjenjuje uz ostale filtre. Svaki uvjet
                            mora imati vrijednost.
                        </p>
                        <GroupEditor
                            fields={fields.filter(
                                (item) => !item.hidden && !item.lookup,
                            )}
                            group={group}
                            canAdd={countRules(group) < maxRuleCount}
                            onChange={(next) => {
                                setGroup(next);
                                setChanges({
                                    ...changes,
                                    rules: JSON.stringify(next),
                                });
                            }}
                        />
                    </>
                ) : field ? (
                    <FilterEditor
                        key={field.key}
                        field={field}
                        value={updated[field.key] ?? ''}
                        onResolve={(choice) => {
                            if (
                                !field.options.some(
                                    (option) => option.value === choice.value,
                                )
                            )
                                setChoices((previous) => ({
                                    ...previous,
                                    [field.key]: [
                                        ...(previous[field.key] ?? []),
                                        choice,
                                    ],
                                }));
                        }}
                        onChange={(value) =>
                            setChanges((previous) => ({
                                ...previous,
                                [field.key]: value,
                            }))
                        }
                    />
                ) : (
                    <>
                        <FieldPicker
                            filters={fields}
                            values={updated}
                            onSelect={setKey}
                        />
                        {advanced && (
                            <button
                                type="button"
                                className="mt-2 flex w-full items-center justify-between rounded-md border-t px-2 py-3 hover:bg-muted"
                                onClick={() => setKey('rules')}
                            >
                                Napredni filtar{' '}
                                <span className="text-xs text-muted-foreground">
                                    I / ILI
                                </span>
                            </button>
                        )}
                    </>
                )}
            </div>
            {(invalid || invalidGroup) && (
                <p className="text-xs text-destructive">
                    Dopunite ili ispravite uvjete prije primjene.
                </p>
            )}
            <div className="sticky bottom-0 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-inherit pt-3">
                {field && isActive(updated[field.key]) && (
                    <button
                        type="button"
                        className="mr-auto px-1 py-2 text-muted-foreground hover:underline"
                        onClick={() =>
                            setChanges({ ...changes, [field.key]: '' })
                        }
                    >
                        Očisti
                    </button>
                )}
                <Button
                    type="button"
                    size="sm"
                    variant="plain"
                    onClick={cancel}
                >
                    Odustani
                </Button>
                <Button
                    type="button"
                    size="sm"
                    disabled={
                        invalid ||
                        !!invalidGroup ||
                        !Object.keys(changes).length
                    }
                    onClick={() => apply(changes)}
                >
                    Primijeni filtre
                </Button>
            </div>
        </div>
    );
}
