'use client';
import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import { Copy, Delete, Drag } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { DatabaseCell, type RelationRow } from './DatabaseCell';
import { DatabaseHeader, type HeaderActions } from './DatabaseHeader';
import { DatabaseInlineNew } from './DatabaseInlineNew';
import { aggregate } from './databaseCalculation';
import {
    computed,
    type DatabaseViewProps,
    numeric,
    optionsFor,
    property,
    titleColumn,
} from './databaseModel';
import type { MonthGroup } from './databaseMonths';
import { orderBy } from './databaseRules';
import { useKnowledgeContext } from './knowledgeHooks';

type TableProps = Omit<DatabaseViewProps, 'column' | 'today' | 'onCreate'> & {
    relations: RelationRow[];
    view: KnowledgeView;
    months?: MonthGroup[];
    actions: HeaderActions;
    titleWidth?: number;
    onAdd: (title: string) => Promise<boolean>;
    onMoveRow: (
        source: KnowledgeItem,
        target: KnowledgeItem,
        after: boolean,
    ) => void;
    onDuplicate: (row: KnowledgeItem) => void;
    onTrash: (row: KnowledgeItem) => void;
};
type Calculation = NonNullable<KnowledgeColumn['aggregate']>;
const labels = {
    sum: 'Zbroj',
    average: 'Prosjek',
    min: 'Minimum',
    max: 'Maksimum',
    count: 'Broj vrijednosti',
};
export function KnowledgeTable({
    rows,
    compact,
    allRows,
    columns,
    relations,
    pending,
    canEdit,
    base,
    view,
    months,
    actions,
    titleWidth,
    onMoveRow,
    onAdd,
    onChange,
    onDuplicate,
    onTrash,
}: TableProps) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    const [totals, setTotals] = useState<Record<string, Calculation>>({});
    const fields = [{ ...titleColumn, width: titleWidth }, ...columns];
    const sorts = orderBy(view);
    const source = useRef<string | null>(null);
    const moving = useRef<KnowledgeItem | null>(null);
    const [over, setOver] = useState('');
    const [resize, setResize] = useState<{ key: string; width: number }>();
    const widths = fields.map((c) =>
        resize?.key === c.key ? resize.width : (c.width ?? (c.key ? 196 : 248)),
    );
    const movable = canEdit && !pending && !sorts.length && !months;
    const options = new Map(
        columns
            .filter((c) => ['select', 'multi', 'person'].includes(c.type))
            .map((c) => [c.key, optionsFor(c, allRows)]),
    );
    return (
        <div
            className={cx(
                'relative max-w-full overflow-auto rounded-md border',
                compact ? 'max-h-[min(24rem,55dvh)]' : 'max-h-[60dvh]',
            )}
        >
            <table
                className="min-w-full table-fixed text-left text-sm"
                style={{
                    width: widths.reduce((sum, n) => sum + n, canEdit ? 80 : 0),
                }}
            >
                <caption className="sr-only">
                    {view.name} · {rows.length}
                </caption>
                <colgroup>
                    {fields.map((field, i) => (
                        <col key={field.key} style={{ width: widths[i] }} />
                    ))}
                    {canEdit && <col style={{ width: 80 }} />}
                </colgroup>
                <thead className="sticky top-0 z-20 bg-muted text-xs text-muted-foreground">
                    <tr>
                        {fields.map((column, i) => (
                            <DatabaseHeader
                                column={column}
                                key={column.key}
                                columns={columns}
                                actions={actions}
                                sorts={sorts}
                                editable={canEdit && !pending}
                                width={widths[i]}
                                source={source}
                                preview={(width) =>
                                    setResize(
                                        width
                                            ? { key: column.key, width }
                                            : undefined,
                                    )
                                }
                            />
                        ))}
                        {canEdit && (
                            <th scope="col" className="px-2">
                                Radnje
                            </th>
                        )}
                    </tr>
                </thead>
                {(months ?? [{ key: '', label: '', rows }]).map((month) => (
                    <tbody key={month.key}>
                        {month.label && (
                            <tr className="border-t bg-muted/50">
                                <th
                                    scope="rowgroup"
                                    colSpan={fields.length + (canEdit ? 1 : 0)}
                                    className="px-2 py-1.5 font-medium"
                                >
                                    <span className="sticky left-2">
                                        {month.label} · {month.rows.length}
                                    </span>
                                </th>
                            </tr>
                        )}
                        {month.rows.map((row) => (
                            <tr
                                key={row.id}
                                className={cx(
                                    'border-t align-top hover:bg-muted/20',
                                    activeId === row.id &&
                                        'bg-primary/10 hover:bg-primary/10',
                                    over === row.id &&
                                        'bg-sky-100 dark:bg-sky-950',
                                )}
                                onDragOver={(event) => {
                                    if (
                                        !movable ||
                                        !moving.current ||
                                        moving.current.id === row.id
                                    )
                                        return;
                                    event.preventDefault();
                                    setOver(row.id);
                                }}
                                onDrop={(event) => {
                                    if (
                                        !movable ||
                                        !moving.current ||
                                        moving.current.id === row.id
                                    )
                                        return;
                                    event.preventDefault();
                                    const bounds =
                                        event.currentTarget.getBoundingClientRect();
                                    onMoveRow(
                                        moving.current,
                                        row,
                                        event.clientY >
                                            bounds.top + bounds.height / 2,
                                    );
                                    moving.current = null;
                                    setOver('');
                                }}
                            >
                                {fields.map((column) => (
                                    <td
                                        key={column.key}
                                        className="border-r last:border-0"
                                    >
                                        <div className="flex min-w-0 items-center gap-1">
                                            {!column.key && movable && (
                                                <button
                                                    type="button"
                                                    draggable
                                                    title={`Premjesti redak · ${row.title}`}
                                                    className="cursor-grab rounded px-1 py-2 text-muted-foreground hover:bg-muted"
                                                    onDragStart={(event) => {
                                                        moving.current = row;
                                                        event.dataTransfer.effectAllowed =
                                                            'move';
                                                        event.dataTransfer.setData(
                                                            'application/x-gredice-row',
                                                            'move',
                                                        );
                                                    }}
                                                    onDragEnd={() => {
                                                        moving.current = null;
                                                        setOver('');
                                                    }}
                                                    onKeyDown={(event) => {
                                                        if (
                                                            event.key !==
                                                                'ArrowUp' &&
                                                            event.key !==
                                                                'ArrowDown'
                                                        )
                                                            return;
                                                        event.preventDefault();
                                                        const after =
                                                            event.key ===
                                                            'ArrowDown';
                                                        const target =
                                                            rows[
                                                                rows.indexOf(
                                                                    row,
                                                                ) +
                                                                    (after
                                                                        ? 1
                                                                        : -1)
                                                            ];
                                                        if (target)
                                                            onMoveRow(
                                                                row,
                                                                target,
                                                                after,
                                                            );
                                                    }}
                                                >
                                                    <Drag className="size-4" />
                                                </button>
                                            )}
                                            {!column.key && (
                                                <Link
                                                    prefetch={false}
                                                    aria-label={`Otvori zapis · ${row.title}`}
                                                    title="Otvori zapis"
                                                    className="p-1 text-muted-foreground hover:text-foreground"
                                                    href={`${base}/${row.id}`}
                                                    aria-current={
                                                        activeId === row.id
                                                            ? true
                                                            : undefined
                                                    }
                                                >
                                                    ↗
                                                </Link>
                                            )}
                                            <div
                                                className={cx(
                                                    'min-w-0 flex-1',
                                                    !column.key &&
                                                        'font-medium',
                                                )}
                                            >
                                                <DatabaseCell
                                                    column={column}
                                                    label={`${column.name} · ${row.title}`}
                                                    editable={canEdit}
                                                    value={property(
                                                        row,
                                                        column.key,
                                                    )}
                                                    options={options.get(
                                                        column.key,
                                                    )}
                                                    relations={relations}
                                                    pending={pending}
                                                    onCommit={(value) =>
                                                        onChange(
                                                            row,
                                                            column.key,
                                                            value,
                                                        )
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </td>
                                ))}
                                {canEdit && (
                                    <td>
                                        <div className="flex gap-1 p-1">
                                            <IconButton
                                                disabled={pending}
                                                size="sm"
                                                variant="plain"
                                                aria-label={`Dupliciraj · ${row.title}`}
                                                onClick={() => onDuplicate(row)}
                                            >
                                                <Copy className="size-4" />
                                            </IconButton>
                                            <IconButton
                                                disabled={
                                                    pending ||
                                                    activeId === row.id
                                                }
                                                size="sm"
                                                variant="plain"
                                                title={
                                                    activeId === row.id
                                                        ? 'Najprije zatvorite zapis.'
                                                        : undefined
                                                }
                                                aria-label={`Ukloni · ${row.title}`}
                                                onClick={() => onTrash(row)}
                                            >
                                                <Delete className="size-4" />
                                            </IconButton>
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                ))}
                {canEdit && (
                    <tbody>
                        <tr className="border-t">
                            <td colSpan={fields.length + 1}>
                                <DatabaseInlineNew
                                    pending={pending}
                                    add={onAdd}
                                />
                            </td>
                        </tr>
                    </tbody>
                )}
                <tfoot className="border-t text-xs text-muted-foreground">
                    <tr>
                        <td className="p-2">{rows.length} zapisa</td>
                        {columns.map((column) => {
                            const numbers = rows.flatMap((row) => {
                                const n = numeric(property(row, column.key));
                                return n === undefined ? [] : [n];
                            });
                            const calc = totals[column.key] ?? 'sum';
                            return (
                                <td className="px-2" key={column.key}>
                                    {(computed(column) ||
                                        column.type === 'number') && (
                                        <div className="flex items-center justify-between gap-2">
                                            <select
                                                aria-label={`Izračun · ${column.name}`}
                                                value={calc}
                                                className="min-w-0 bg-transparent py-2"
                                                onChange={(event) => {
                                                    const value =
                                                        event.currentTarget
                                                            .value;
                                                    if (
                                                        value === 'sum' ||
                                                        value === 'average' ||
                                                        value === 'count' ||
                                                        value === 'min' ||
                                                        value === 'max'
                                                    )
                                                        setTotals({
                                                            ...totals,
                                                            [column.key]: value,
                                                        });
                                                }}
                                            >
                                                {Object.entries(labels).map(
                                                    ([v, label]) => (
                                                        <option
                                                            key={v}
                                                            value={v}
                                                        >
                                                            {label}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                            <span className="font-medium tabular-nums text-foreground">
                                                {aggregate(numbers, calc)}
                                            </span>
                                        </div>
                                    )}
                                </td>
                            );
                        })}
                        {canEdit && <td />}
                    </tr>
                </tfoot>
            </table>
        </div>
    );
}
