import { useState } from 'react';
import { Add, Close } from '../icons';
import { FilterEditor } from './FilterEditor';
import {
    type FilterGroup,
    type FilterOption,
    type FilterRule,
    maxGroupDepth,
} from './model';

export function GroupEditor({
    group,
    fields,
    onChange,
    depth = 1,
    canAdd,
}: {
    group: FilterGroup;
    fields: FilterOption[];
    onChange: (next: FilterGroup) => void;
    depth?: number;
    canAdd: boolean;
}) {
    const [rowKeys, setRowKeys] = useState(() =>
        group.rules.map((_, index) => String(index)),
    );
    function append(rule: FilterGroup | FilterRule) {
        setRowKeys([...rowKeys, crypto.randomUUID()]);
        onChange({ ...group, rules: [...group.rules, rule] });
    }
    function change(index: number, rule: FilterGroup | FilterRule) {
        onChange({ ...group, rules: group.rules.with(index, rule) });
    }
    const empty = { key: '', value: '' };
    return (
        <div className="min-w-0 space-y-3">
            <select
                className="rounded-md border bg-background p-2 text-sm"
                aria-label="Poveži uvjete"
                value={group.join}
                onChange={(event) =>
                    onChange({
                        ...group,
                        join: event.target.value === 'or' ? 'or' : 'and',
                    })
                }
            >
                <option value="and">Svi uvjeti (I)</option>
                <option value="or">Bilo koji uvjet (ILI)</option>
            </select>
            {group.rules.map((rule, index) => {
                const field =
                    'key' in rule
                        ? fields.find((item) => item.key === rule.key)
                        : undefined;
                return (
                    <div
                        key={rowKeys[index]}
                        className="relative min-w-0 border-l-2 border-primary/30 pl-2"
                    >
                        <button
                            type="button"
                            className="absolute right-0 top-0 rounded p-2 hover:bg-muted"
                            aria-label={
                                'rules' in rule
                                    ? 'Ukloni grupu'
                                    : 'Ukloni uvjet'
                            }
                            onClick={() => {
                                setRowKeys(
                                    rowKeys.filter((_, i) => i !== index),
                                );
                                onChange({
                                    ...group,
                                    rules: group.rules.filter(
                                        (_, i) => i !== index,
                                    ),
                                });
                            }}
                        >
                            <Close className="size-4" />
                        </button>
                        {'rules' in rule ? (
                            <GroupEditor
                                fields={fields}
                                group={rule}
                                depth={depth + 1}
                                canAdd={canAdd}
                                onChange={(value) => change(index, value)}
                            />
                        ) : (
                            <>
                                <select
                                    className="mb-1 max-w-[calc(100%-2.5rem)] rounded-md border bg-background p-2 text-sm"
                                    aria-label="Svojstvo"
                                    value={rule.key}
                                    onChange={(event) =>
                                        change(index, {
                                            key: event.target.value,
                                            value: '',
                                        })
                                    }
                                >
                                    <option value="">Odaberi svojstvo</option>
                                    {fields.map((item) => (
                                        <option key={item.key} value={item.key}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                                {field && (
                                    <FilterEditor
                                        key={field.key}
                                        field={{
                                            ...field,
                                            options: field.options.filter(
                                                (item) =>
                                                    item.value &&
                                                    item.value !== 'all',
                                            ),
                                        }}
                                        value={rule.value}
                                        onChange={(value) =>
                                            change(index, { ...rule, value })
                                        }
                                    />
                                )}
                            </>
                        )}
                    </div>
                );
            })}
            <div className="flex flex-wrap gap-3 text-sm text-primary">
                <button
                    type="button"
                    className="flex items-center gap-1 py-1 disabled:opacity-50"
                    disabled={!canAdd}
                    onClick={() => append(empty)}
                >
                    <Add className="size-4" />
                    Uvjet
                </button>
                {depth < maxGroupDepth && (
                    <button
                        type="button"
                        className="flex items-center gap-1 py-1 disabled:opacity-50"
                        disabled={!canAdd || group.rules.length >= 12}
                        onClick={() =>
                            append({
                                join: group.join === 'and' ? 'or' : 'and',
                                rules: [empty],
                            })
                        }
                    >
                        <Add className="size-4" />
                        Grupa
                    </button>
                )}
            </div>
        </div>
    );
}
