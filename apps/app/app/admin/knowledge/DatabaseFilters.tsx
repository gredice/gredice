import {
    filterOperators,
    type KnowledgeFilter,
    type KnowledgeFilterGroup,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Close } from '@gredice/ui/icons';
import { operatorLabels } from './databaseModel';
import { newFilter } from './databaseRules';

const fieldClass =
    'h-8 min-w-0 max-w-full rounded-md border bg-card px-2 text-sm';

export function DatabaseFilters({
    node,
    fields,
    remaining,
    update,
    depth = 0,
    remove,
}: {
    node: KnowledgeFilterGroup;
    fields: { label: string; value: string }[];
    remaining: number;
    update: (value: Partial<KnowledgeFilterGroup>) => void;
    depth?: number;
    remove?: () => void;
}) {
    const { filters = [], groups = [] } = node;
    return (
        <fieldset className="min-w-0 space-y-2 rounded-md border p-2 text-sm">
            <legend className="px-1 font-medium">
                {depth ? 'Grupa' : 'Filtri'}
            </legend>
            <div className="flex items-center justify-between gap-2">
                <select
                    aria-label={depth ? 'Uvjeti grupe' : 'Povezivanje filtara'}
                    className={fieldClass}
                    value={node.combine ?? 'and'}
                    onChange={(event) =>
                        update({
                            combine: event.target.value === 'or' ? 'or' : 'and',
                        })
                    }
                >
                    <option value="and">Svi uvjeti (I)</option>
                    <option value="or">Barem jedan uvjet (ILI)</option>
                </select>
                {remove && (
                    <IconButton title="Ukloni grupu" size="xs" onClick={remove}>
                        <Close className="size-4" />
                    </IconButton>
                )}
            </div>
            {filters.map((filter, index) => {
                function change(patch: Partial<KnowledgeFilter>) {
                    update({
                        filters: filters.map((item) =>
                            item.id === filter.id
                                ? { ...item, ...patch }
                                : item,
                        ),
                    });
                }
                return (
                    <div
                        key={filter.id}
                        className="flex flex-wrap items-center gap-1"
                    >
                        <select
                            className={fieldClass}
                            aria-label={`Svojstvo filtra ${index + 1}`}
                            value={filter.key}
                            onChange={(event) =>
                                change({ key: event.target.value })
                            }
                        >
                            {fields.map((item) => (
                                <option key={item.value} value={item.value}>
                                    {item.label}
                                </option>
                            ))}
                        </select>
                        <select
                            className={fieldClass}
                            aria-label="Uvjet"
                            value={filter.operator}
                            onChange={(event) => {
                                const operator = filterOperators.find(
                                    (value) => value === event.target.value,
                                );
                                if (operator) change({ operator });
                            }}
                        >
                            {filterOperators.map((operator) => (
                                <option key={operator} value={operator}>
                                    {operatorLabels[operator]}
                                </option>
                            ))}
                        </select>
                        {!['empty', 'filled'].includes(filter.operator) && (
                            <input
                                className={`${fieldClass} flex-1 basis-32`}
                                aria-label="Vrijednost"
                                placeholder="Vrijednost"
                                value={filter.value}
                                maxLength={2048}
                                onChange={(event) =>
                                    change({ value: event.target.value })
                                }
                            />
                        )}
                        <IconButton
                            size="xs"
                            title={`Ukloni filtar ${index + 1}`}
                            onClick={() =>
                                update({
                                    filters: filters.filter(
                                        (item) => item.id !== filter.id,
                                    ),
                                })
                            }
                        >
                            <Close className="size-4" />
                        </IconButton>
                    </div>
                );
            })}
            {groups.map((child) => (
                <DatabaseFilters
                    key={child.id}
                    node={child}
                    fields={fields}
                    depth={depth + 1}
                    remaining={remaining}
                    update={(patch) =>
                        update({
                            groups: groups.map((group) =>
                                group.id === child.id
                                    ? { ...child, ...patch }
                                    : group,
                            ),
                        })
                    }
                    remove={() =>
                        update({
                            groups: groups.filter(
                                (group) => group.id !== child.id,
                            ),
                        })
                    }
                />
            ))}
            <div className="flex flex-wrap gap-1">
                <Button
                    variant="plain"
                    size="xs"
                    disabled={remaining < 1}
                    onClick={() =>
                        update({ filters: [...filters, newFilter()] })
                    }
                >
                    + Filtar
                </Button>
                {depth < 2 && (
                    <Button
                        variant="plain"
                        size="xs"
                        disabled={remaining < 2}
                        onClick={() =>
                            update({
                                groups: [
                                    ...groups,
                                    {
                                        id: crypto.randomUUID(),
                                        combine: 'or',
                                        filters: [newFilter()],
                                    },
                                ],
                            })
                        }
                    >
                        + Grupa filtara
                    </Button>
                )}
            </div>
        </fieldset>
    );
}
