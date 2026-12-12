import type {
    KnowledgeColumn,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowDown, ArrowUp, Drag } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { DatabaseCell } from './DatabaseCell';
import { type DatabaseViewProps, property } from './databaseModel';
import { useKnowledgeContext } from './knowledgeHooks';
import type { useDatabaseViewDrag } from './useDatabaseViewDrag';

type CardProps = Pick<
    DatabaseViewProps,
    'base' | 'column' | 'canEdit' | 'pending' | 'onChange' | 'onPlace'
> & {
    row: KnowledgeItem;
    previous?: KnowledgeItem;
    next?: KnowledgeItem;
    group: string;
    values: string[];
    cells: { column: KnowledgeColumn; options: string[] }[];
    drag: ReturnType<typeof useDatabaseViewDrag>;
};

export function DatabaseBoardCard({
    row,
    group,
    column,
    values,
    cells,
    drag,
    base,
    canEdit,
    pending,
    onChange,
    onPlace,
    previous,
    next,
}: CardProps) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    return (
        <li
            data-record-id={row.id}
            {...drag.source(row)}
            className={cx(
                'group/dbcard space-y-1.5 rounded-lg border bg-card p-3 text-sm shadow-sm transition-colors hover:border-muted-foreground/50 [&[draggable=true]]:cursor-grab [&[draggable=true]]:active:cursor-grabbing',
                activeId === row.id && 'bg-primary/10 border-primary/40',
            )}
        >
            <div className="flex items-start gap-1">
                <Link
                    className="min-w-0 flex-1 rounded-sm font-medium [overflow-wrap:anywhere] hover:underline"
                    href={`${base}/${row.id}`}
                    aria-current={activeId === row.id ? true : undefined}
                    draggable={false}
                    prefetch={false}
                >
                    {row.title}
                </Link>
                {canEdit && onPlace && (previous || next) && (
                    <span className="flex group-focus-within/dbcard:opacity-100 group-hover/dbcard:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:none)]:[&_button]:size-10">
                        <IconButton
                            title={`Pomakni gore · ${row.title}`}
                            size="xs"
                            disabled={pending || !previous}
                            onClick={() => onPlace(row, group, previous)}
                        >
                            <ArrowUp className="size-3.5" />
                        </IconButton>
                        <IconButton
                            title={`Pomakni dolje · ${row.title}`}
                            size="xs"
                            disabled={pending || !next}
                            onClick={() => onPlace(row, group, next, true)}
                        >
                            <ArrowDown className="size-3.5" />
                        </IconButton>
                    </span>
                )}
                {canEdit && (
                    <Drag
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground/60 opacity-0 group-hover/dbcard:opacity-100"
                    />
                )}
            </div>
            {cells.length > 0 && (
                <dl>
                    {cells.map(({ column: cell, options }) => (
                        <div
                            className="grid grid-cols-[30%_minmax(0,1fr)] items-center gap-1"
                            key={cell.key}
                        >
                            <dt
                                className="truncate text-xs text-muted-foreground"
                                title={cell.name}
                            >
                                {cell.name}
                            </dt>
                            <dd className="min-w-0">
                                <DatabaseCell
                                    column={cell}
                                    label={`${cell.name} · ${row.title}`}
                                    value={property(row, cell.key)}
                                    editable={canEdit}
                                    pending={pending}
                                    options={options}
                                    onCommit={(value) =>
                                        onChange(row, cell.key, value)
                                    }
                                />
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
            {canEdit && (
                <select
                    aria-label={`${column.name} · ${row.title}`}
                    value={group}
                    disabled={pending}
                    className="h-8 w-full truncate rounded-md border bg-card px-1 text-xs disabled:opacity-60 [@media(hover:none)]:h-10"
                    onChange={(event) =>
                        void drag.move(row, event.target.value)
                    }
                >
                    {values.map((option) => (
                        <option key={option} value={option}>
                            {option || 'Bez vrijednosti'}
                        </option>
                    ))}
                </select>
            )}
        </li>
    );
}
