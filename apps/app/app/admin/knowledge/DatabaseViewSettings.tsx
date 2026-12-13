'use client';
import {
    type KnowledgeColumn,
    type KnowledgeItem,
    type KnowledgeView,
    viewTypes,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import type { RelationRow } from './DatabaseCell';
import { DatabaseChartSettings } from './DatabaseChartSettings';
import { DatabaseFilters } from './DatabaseFilters';

import { DatabaseSorts } from './DatabaseSorts';
import { canGroup, titleColumn, viewLabels } from './databaseModel';
import { monthColumn } from './databaseMonths';
import { orderBy, ruleCount } from './databaseRules';
export function DatabaseViewSettings({
    view,
    columns,
    rows,
    relations,
    update,
    editColumn,
    moveColumn,
    canEdit,
    pending,
}: {
    view: KnowledgeView;
    columns: KnowledgeColumn[];
    rows: KnowledgeItem[];
    relations: RelationRow[];
    update: (changes: Partial<KnowledgeView>) => void;
    editColumn: (column: KnowledgeColumn) => void;
    moveColumn: (index: number, delta: number) => void;
    canEdit: boolean;
    pending: boolean;
}) {
    const sorted = [titleColumn, ...columns].map((c) => ({
        value: c.key,
        label: c.name,
    }));
    const dates = columns.filter((c) => c.type === 'date');
    const start = view.date ?? dates[0]?.key;
    return (
        <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-end gap-3">
                <Input
                    fullWidth={false}
                    label="Naziv prikaza"
                    value={view.name}
                    maxLength={80}
                    onChange={(e) => update({ name: e.target.value })}
                />
                <SelectItems
                    label="Vrsta prikaza"
                    value={view.type}
                    items={viewTypes.map((value) => ({
                        value,
                        label: viewLabels[value],
                    }))}
                    onValueChange={(type) => update({ type })}
                />
                {view.type === 'table' && dates.length > 0 && (
                    <SelectItems
                        label="Grupiraj po mjesecu"
                        value={monthColumn(view, columns) ?? ''}
                        items={[
                            { value: '', label: 'Bez grupiranja' },
                            ...dates.map((c) => ({
                                value: c.key,
                                label: c.name,
                            })),
                        ]}
                        onValueChange={(monthGroup) =>
                            update({ monthGroup: monthGroup || undefined })
                        }
                    />
                )}
                {view.type === 'board' && (
                    <SelectItems
                        label="Grupiraj prema"
                        value={
                            columns.find(
                                (c) => c.key === view.group && canGroup(c),
                            )?.key ??
                            columns.find((c) => c.type === 'select')?.key ??
                            columns.find(canGroup)?.key ??
                            ''
                        }
                        items={columns
                            .filter(canGroup)
                            .map((c) => ({ value: c.key, label: c.name }))}
                        onValueChange={(group) => update({ group })}
                    />
                )}
                {(view.type === 'calendar' || view.type === 'timeline') && (
                    <SelectItems
                        label={
                            view.type === 'timeline'
                                ? 'Početak'
                                : 'Prikaži prema'
                        }
                        value={
                            view.date ??
                            columns.find((c) => c.type === 'date')?.key ??
                            ''
                        }
                        items={columns
                            .filter((c) => c.type === 'date')
                            .map((c) => ({ value: c.key, label: c.name }))}
                        onValueChange={(date) =>
                            update({
                                date,
                                endDate:
                                    date === view.endDate
                                        ? undefined
                                        : view.endDate,
                            })
                        }
                    />
                )}
                {view.type === 'timeline' && (
                    <SelectItems
                        label="Završetak"
                        value={view.endDate ?? ''}
                        items={[
                            { value: '', label: 'Jedan dan' },
                            ...dates
                                .filter((c) => c.key !== start)
                                .map((c) => ({ value: c.key, label: c.name })),
                        ]}
                        onValueChange={(endDate) =>
                            update({ endDate: endDate || undefined })
                        }
                    />
                )}
            </div>
            {view.type === 'chart' && (
                <DatabaseChartSettings
                    view={view}
                    columns={columns}
                    update={update}
                />
            )}
            <DatabaseFilters
                node={view}
                fields={[titleColumn, ...columns]}
                rows={rows}
                relations={relations}
                remaining={20 - ruleCount(view)}
                update={update}
            />
            <DatabaseSorts
                fields={sorted}
                sorts={orderBy(view)}
                update={(sorts) =>
                    update({ sorts, sort: undefined, descending: undefined })
                }
            />
            <details>
                <summary className="cursor-pointer text-sm font-medium">
                    Svojstva · {columns.length}
                </summary>
                <div className="mt-2 grid gap-1">
                    {columns.map((column, index) => (
                        <div
                            className="flex items-center gap-2 text-sm"
                            key={column.key}
                        >
                            <label className="flex min-w-0 flex-1 items-center gap-2 break-all">
                                <input
                                    type="checkbox"
                                    checked={!view.hidden?.includes(column.key)}
                                    onChange={(event) =>
                                        update({
                                            hidden: event.target.checked
                                                ? (view.hidden ?? []).filter(
                                                      (k) => k !== column.key,
                                                  )
                                                : [
                                                      ...(view.hidden ?? []),
                                                      column.key,
                                                  ],
                                        })
                                    }
                                />
                                {column.name}
                            </label>
                            {canEdit && (
                                <>
                                    <Button
                                        size="sm"
                                        variant="plain"
                                        disabled={pending || !index}
                                        aria-label={`Pomakni gore · ${column.name}`}
                                        onClick={() => moveColumn(index, -1)}
                                    >
                                        ↑
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="plain"
                                        disabled={
                                            pending ||
                                            index === columns.length - 1
                                        }
                                        aria-label={`Pomakni dolje · ${column.name}`}
                                        onClick={() => moveColumn(index, 1)}
                                    >
                                        ↓
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="plain"
                                        disabled={pending}
                                        onClick={() => editColumn(column)}
                                    >
                                        Uredi
                                    </Button>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            </details>
        </div>
    );
}
