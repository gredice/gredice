import type {
    KnowledgeColumn,
    KnowledgeFilter,
    KnowledgeFilterGroup,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Close } from '@gredice/ui/icons';
import type { RelationRow } from './DatabaseCell';
import { DatabaseFilterInput } from './DatabaseFilterInput';
import {
    filterChoices,
    filterLabel,
    needsValue,
    titleColumn,
} from './databaseModel';
import { newFilter } from './databaseRules';

const fieldClass =
    'h-8 min-w-0 max-w-full rounded-md border bg-card px-2 text-sm';

export function DatabaseFilters({
    node,
    fields,
    rows,
    relations,
    remaining,
    update,
    depth = 0,
    remove,
}: {
    node: KnowledgeFilterGroup;
    fields: KnowledgeColumn[];
    rows: KnowledgeItem[];
    relations: RelationRow[];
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
                const column =
                    fields.find((field) => field.key === filter.key) ??
                    titleColumn;
                const operators = filterChoices(column);
                if (!operators.includes(filter.operator))
                    operators.push(filter.operator);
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
                            onChange={(event) => {
                                const field = fields.find(
                                    (item) => item.key === event.target.value,
                                );
                                if (field)
                                    change({
                                        key: field.key,
                                        operator: filterChoices(field)[0],
                                        value: '',
                                    });
                            }}
                        >
                            {fields.map((item) => (
                                <option key={item.key} value={item.key}>
                                    {item.name}
                                </option>
                            ))}
                        </select>
                        <select
                            className={fieldClass}
                            aria-label="Uvjet"
                            value={filter.operator}
                            onChange={(event) => {
                                const operator = operators.find(
                                    (value) => value === event.target.value,
                                );
                                if (operator)
                                    change({
                                        operator,
                                        value: needsValue(operator)
                                            ? filter.value
                                            : '',
                                    });
                            }}
                        >
                            {operators.map((operator) => (
                                <option key={operator} value={operator}>
                                    {filterLabel(operator, column)}
                                </option>
                            ))}
                        </select>
                        {needsValue(filter.operator) && (
                            <DatabaseFilterInput
                                column={column}
                                filter={filter}
                                rows={rows}
                                relations={relations}
                                onChange={(value) => change({ value })}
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
                    rows={rows}
                    relations={relations}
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
