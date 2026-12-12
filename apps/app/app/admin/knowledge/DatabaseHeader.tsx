import type {
    KnowledgeColumn,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import {
    ArrowDown,
    ArrowUp,
    Drag,
    Edit,
    Filter,
    MoreHorizontal,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';
import { useRef, useState } from 'react';

export type HeaderActions = {
    onColumn: (column: KnowledgeColumn) => void;
    onMoveColumn: (source: string, target: string) => void;
    onResize: (key: string, width: number) => Promise<boolean>;
    onSort: (sorts: KnowledgeSort[]) => void;
    onHide: (key: string) => void;
    onFilter: (key: string) => void;
};

export function DatabaseHeader({
    column,
    sorts,
    columns,
    actions,
    editable,
    width,
    preview,
    source,
}: {
    column: KnowledgeColumn;
    columns: KnowledgeColumn[];
    sorts: KnowledgeSort[];
    actions: HeaderActions;
    editable: boolean;
    width: number;
    preview: (width?: number) => void;
    source: React.RefObject<string | null>;
}) {
    const { key, name } = column;
    const index = columns.findIndex((item) => item.key === key);
    const priority = sorts.findIndex((item) => item.key === key);
    const current = sorts[priority];
    const [menu, setMenu] = useState(false);
    const [over, setOver] = useState(false);
    const resize = useRef<{ x: number; width: number } | null>(null);
    const limit = (v: number) => Math.max(120, Math.min(720, Math.round(v)));
    function sort(descending: boolean, append = false) {
        const next = append ? sorts.filter((item) => item.key !== key) : [];
        actions.onSort([...next, { key, descending }]);
    }
    async function save(next: number) {
        if (editable) await actions.onResize(key, limit(next));
        preview();
    }

    return (
        <th
            scope="col"
            aria-sort={
                current
                    ? current.descending
                        ? 'descending'
                        : 'ascending'
                    : 'none'
            }
            className={cx(
                'relative border-r font-medium',
                over && 'bg-sky-100 dark:bg-sky-950',
            )}
            onContextMenu={(event) => {
                event.preventDefault();
                setMenu(true);
            }}
            onDragOver={(event) => {
                if (
                    editable &&
                    key &&
                    source.current &&
                    source.current !== key
                ) {
                    event.preventDefault();
                    setOver(true);
                }
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
                setOver(false);
                if (
                    !editable ||
                    !key ||
                    !source.current ||
                    key === source.current
                )
                    return;
                event.preventDefault();
                actions.onMoveColumn(source.current, key);
                source.current = null;
            }}
        >
            <div className="flex items-center px-1">
                <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1 py-2 pl-1 text-left hover:text-foreground"
                    draggable={editable && !!key}
                    onDragStart={(event) => {
                        if (!editable || !key) {
                            event.preventDefault();
                            return;
                        }
                        source.current = key;
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData(
                            'application/x-gredice-column',
                            'move',
                        );
                    }}
                    onDragEnd={() => {
                        source.current = null;
                    }}
                    title={name}
                    onClick={(event) =>
                        sort(
                            current ? !current.descending : false,
                            event.shiftKey && sorts.length < 10,
                        )
                    }
                >
                    {editable && key && (
                        <Drag
                            aria-hidden
                            className="size-3 shrink-0 text-muted-foreground/60"
                        />
                    )}
                    <span className="truncate">{name}</span>
                    {current && (
                        <span>
                            {current.descending ? '↓' : '↑'}
                            {sorts.length > 1 && priority + 1}
                        </span>
                    )}
                </button>
                <DropdownMenu open={menu} onOpenChange={setMenu}>
                    <DropdownMenuTrigger
                        aria-label={`Izbornik stupca · ${name}`}
                        className="grid size-7 shrink-0 place-items-center rounded hover:bg-muted"
                    >
                        <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="start"
                        className="ph-no-capture min-w-44"
                    >
                        {editable && key && (
                            <DropdownMenuItem
                                startDecorator={<Edit className="size-4" />}
                                onSelect={() => actions.onColumn(column)}
                            >
                                Uredi svojstvo
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                            startDecorator={<ArrowUp className="size-4" />}
                            onSelect={() => sort(false)}
                        >
                            Poredaj uzlazno
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            startDecorator={<ArrowDown className="size-4" />}
                            onSelect={() => sort(true)}
                        >
                            Poredaj silazno
                        </DropdownMenuItem>
                        {!current && sorts.length > 0 && sorts.length < 10 && (
                            <DropdownMenuItem
                                onSelect={() => sort(false, true)}
                            >
                                Dodaj u redoslijed
                            </DropdownMenuItem>
                        )}
                        {current && (
                            <DropdownMenuItem
                                onSelect={() =>
                                    actions.onSort(
                                        sorts.filter(
                                            (item) => item.key !== key,
                                        ),
                                    )
                                }
                            >
                                Ukloni redoslijed
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                            startDecorator={<Filter className="size-4" />}
                            onSelect={() => actions.onFilter(key)}
                        >
                            Filtriraj po svojstvu
                        </DropdownMenuItem>
                        {key && (
                            <DropdownMenuItem
                                onSelect={() => actions.onHide(key)}
                            >
                                Sakrij u prikazu
                            </DropdownMenuItem>
                        )}
                        {editable && key && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    disabled={index <= 0}
                                    onSelect={() =>
                                        actions.onMoveColumn(
                                            key,
                                            columns[index - 1].key,
                                        )
                                    }
                                >
                                    Pomakni ulijevo
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    disabled={index >= columns.length - 1}
                                    onSelect={() =>
                                        actions.onMoveColumn(
                                            key,
                                            columns[index + 1].key,
                                        )
                                    }
                                >
                                    Pomakni udesno
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            {editable && (
                <button
                    type="button"
                    className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none hover:bg-sky-500/60 focus-visible:bg-sky-500/60"
                    aria-label={`Širina stupca · ${name}`}
                    title={`Širina · ${width} px`}
                    onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        resize.current = { x: event.clientX, width };
                    }}
                    onPointerMove={(event) => {
                        if (!resize.current) return;
                        preview(
                            limit(
                                resize.current.width +
                                    event.clientX -
                                    resize.current.x,
                            ),
                        );
                    }}
                    onPointerUp={(event) => {
                        const start = resize.current;
                        resize.current = null;
                        if (start && start.x !== event.clientX)
                            void save(start.width + event.clientX - start.x);
                        else preview();
                    }}
                    onPointerCancel={() => {
                        resize.current = null;
                        preview();
                    }}
                    onKeyDown={(event) => {
                        if (
                            event.key !== 'ArrowLeft' &&
                            event.key !== 'ArrowRight'
                        )
                            return;
                        event.preventDefault();
                        void save(
                            width + (event.key === 'ArrowRight' ? 16 : -16),
                        );
                    }}
                />
            )}
        </th>
    );
}
