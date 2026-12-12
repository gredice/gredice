'use client';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Add,
    Drag,
    File,
    FileText,
    LayoutGrid,
    ListTodo,
    Megaphone,
    Navigate,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { KnowledgeMovePicker } from './KnowledgeMovePicker';
import {
    KnowledgeTreeCommand,
    type TreeCommands,
} from './KnowledgeTreeCommand';
import { KnowledgeTreeMenu, type PageCommand } from './KnowledgeTreeMenu';
import { ancestors, kindLabels, type Summary } from './knowledgeModel';
import {
    type MovePage,
    type ReorderPage,
    useKnowledgeTreeMove,
} from './useKnowledgeTreeMove';

const icons = {
    page: FileText,
    archive: LayoutGrid,
    project: ListTodo,
    social: Megaphone,
};

function openPath(rows: Summary[], id: string) {
    const path = ancestors(rows, id);
    const keys = path.map((row) => row.id);
    if (path[0]?.kind === 'project' || path[0]?.kind === 'social')
        keys.push(path[0].kind);
    return Object.fromEntries(keys.map((key) => [key, true]));
}

export function KnowledgeTree({
    rows,
    selected,
    base,
    moveAction,
    reorderAction,
    commands,
    favorites,
    onFavorite,
    onCreateChild,
    onCreateRoot,
    createLink,
    embedded = false,
}: {
    rows: Summary[];
    selected?: string;
    moveAction?: MovePage;
    reorderAction?: ReorderPage;
    commands?: TreeCommands;
    favorites?: string[];
    onFavorite?: (id: string) => void;
    onCreateChild?: (row: Summary) => void;
    onCreateRoot?: () => void;
    createLink?: (row?: Summary) => ReactNode;
    embedded?: boolean;
    base: '/admin/knowledge' | '/knowledge';
}) {
    const path = ancestors(rows, selected);
    // A selected database can have hundreds of records. Open its ancestors
    // but keep its rows collapsed until the user expands it or visits a row.
    const trail = new Set(
        path.filter((r) => !r.isDatabase || r.id !== selected).map((r) => r.id),
    );
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [showAll, setShowAll] = useState(embedded);
    const [command, setCommand] = useState<{
        row: Summary;
        action: PageCommand;
    }>();
    const [copy, setCopy] = useState<string>();
    const viewport = useRef<HTMLDivElement>(null);
    const current = useRef<HTMLDivElement>(null);
    const movement = useKnowledgeTreeMove(
        rows,
        moveAction,
        reorderAction,
        (parent) =>
            setExpanded((old) => ({ ...old, ...openPath(rows, parent) })),
    );
    useEffect(() => {
        if (!selected || (!showAll && !viewport.current?.clientHeight)) return;
        // Reopen the selected branch even if it was manually collapsed.
        const path = openPath(rows, selected);
        delete path[selected];
        setExpanded((old) =>
            Object.keys(path).some((key) => old[key] === false)
                ? { ...old, ...path }
                : old,
        );
        // Only scroll the outline, leaving the document and its cursor alone.
        const frame = requestAnimationFrame(() => {
            if (!viewport.current || !current.current) return;
            const container = viewport.current.getBoundingClientRect();
            const row = current.current.getBoundingClientRect();
            if (row.top < container.top || row.bottom > container.bottom)
                viewport.current.scrollTop +=
                    row.top -
                    container.top -
                    (container.height - row.height) / 2;
        });
        return () => cancelAnimationFrame(frame);
    }, [rows, selected, showAll]);
    const tree = new Map<string | null, Summary[]>();
    // Keep top-level plans and tasks out of the documentation outline. Their
    // actual parent IDs still describe task nesting and attached notes.
    for (const row of rows) {
        const group =
            row.kind === 'project' || row.kind === 'social' ? row.kind : null;
        const parent = row.parentId ?? group;
        const list = tree.get(parent) ?? [];
        list.push(row);
        tree.set(parent, list);
    }
    function collection(kind: 'project' | 'social', label: string) {
        const count = tree.get(kind)?.length;
        if (!count) return null;
        const open = expanded[kind] ?? path[0]?.kind === kind;
        return (
            <div className="mt-1">
                <button
                    type="button"
                    className="w-full rounded px-2 py-1 text-left text-sm font-medium hover:bg-muted"
                    aria-expanded={open}
                    onClick={() =>
                        setExpanded((old) => ({ ...old, [kind]: !open }))
                    }
                >
                    <Navigate
                        aria-hidden
                        className={cx(
                            'mr-1 inline size-3.5',
                            open && 'rotate-90',
                        )}
                    />{' '}
                    {label} · {count}
                </button>
                {open && branch(kind)}
            </div>
        );
    }
    function branch(parent: string | null): React.ReactNode {
        const children = tree.get(parent);
        if (!children?.length) return null;
        return (
            <ul className={cx('space-y-0.5', parent && 'ml-2 border-l pl-2')}>
                {children.map((row) => {
                    const open = expanded[row.id] ?? trail.has(row.id);
                    const count = tree.get(row.id)?.length;
                    const record = row.kind === 'archive' && !row.isDatabase;
                    const Icon = record ? File : icons[row.kind];
                    const type = record ? 'Zapis' : kindLabels[row.kind];
                    const modify = commands && movement.movable(row);
                    const actions =
                        modify ||
                        onFavorite ||
                        (row.kind === 'page' && createLink);
                    return (
                        <li key={row.id} className="min-w-0">
                            <div
                                ref={selected === row.id ? current : undefined}
                                {...movement.drag(row)}
                                {...movement.drop(row.id)}
                                className={cx(
                                    'group/tree flex items-start rounded-md text-sm hover:bg-muted data-[tree-over=inside]:bg-primary/10 data-[tree-over=inside]:ring-1 data-[tree-over=inside]:ring-inset data-[tree-over=inside]:ring-primary data-[tree-over=before]:shadow-[0_-2px_var(--primary)] data-[tree-over=after]:shadow-[0_2px_var(--primary)]',
                                    selected === row.id &&
                                        'bg-accent text-accent-foreground font-semibold',
                                )}
                            >
                                {count && (
                                    <button
                                        type="button"
                                        className="shrink-0 rounded px-1.5 py-1.5 hover:bg-secondary"
                                        aria-label={`Podstranice · ${row.title}`}
                                        aria-expanded={open}
                                        onClick={() =>
                                            setExpanded((old) => ({
                                                ...old,
                                                [row.id]: !open,
                                            }))
                                        }
                                    >
                                        <Navigate
                                            aria-hidden
                                            className={cx(
                                                'size-3.5',
                                                open && 'rotate-90',
                                            )}
                                        />
                                    </button>
                                )}
                                <Link
                                    href={`${base}/${row.id}`}
                                    prefetch={false}
                                    draggable={false}
                                    title={row.title}
                                    aria-description={type}
                                    aria-current={
                                        row.id === selected ? 'page' : undefined
                                    }
                                    className={cx(
                                        'flex min-w-0 grow items-start gap-1.5 px-1 py-1 hover:underline [overflow-wrap:anywhere]',
                                        !count && 'pl-6',
                                    )}
                                >
                                    <span title={type} className="shrink-0">
                                        {row.icon ? (
                                            <span aria-hidden>{row.icon}</span>
                                        ) : (
                                            <Icon
                                                aria-hidden
                                                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                            />
                                        )}
                                    </span>
                                    <span className="min-w-0 truncate">
                                        {row.title}{' '}
                                        {count && (
                                            <span className="font-normal text-muted-foreground">
                                                {count}
                                            </span>
                                        )}
                                    </span>
                                </Link>
                                {actions ? (
                                    <div className="flex items-center [@media(hover:hover)]:opacity-0 group-hover/tree:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100">
                                        {row.kind === 'page' &&
                                            createLink?.(row)}
                                        {modify &&
                                            row.kind === 'page' &&
                                            onCreateChild && (
                                                <IconButton
                                                    title={`Dodaj podstranicu · ${row.title}`}
                                                    size="xs"
                                                    onClick={() =>
                                                        onCreateChild(row)
                                                    }
                                                >
                                                    <Add className="size-4" />
                                                </IconButton>
                                            )}
                                        <KnowledgeTreeMenu
                                            row={row}
                                            favorite={favorites?.includes(
                                                row.id,
                                            )}
                                            onFavorite={
                                                onFavorite
                                                    ? () => onFavorite(row.id)
                                                    : undefined
                                            }
                                            onMove={
                                                modify
                                                    ? () => movement.pick(row)
                                                    : undefined
                                            }
                                            onCommand={
                                                modify
                                                    ? (action) => {
                                                          setCopy(undefined);
                                                          setCommand({
                                                              row,
                                                              action,
                                                          });
                                                      }
                                                    : undefined
                                            }
                                        />
                                    </div>
                                ) : (
                                    movement.movable(row) && (
                                        <IconButton
                                            title={`Premjesti · ${row.title}`}
                                            size="xs"
                                            disabled={movement.pending}
                                            className="shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing [@media(hover:hover)]:opacity-0 group-hover/tree:opacity-100 focus-visible:opacity-100"
                                            onClick={() => movement.pick(row)}
                                        >
                                            <Drag className="size-4" />
                                        </IconButton>
                                    )
                                )}
                            </div>
                            {open && branch(row.id)}
                        </li>
                    );
                })}
            </ul>
        );
    }
    return (
        <nav
            aria-label="Stranice prostora"
            className={cx(
                'min-w-0 border-t pt-2',
                embedded && 'flex min-h-32 flex-1 flex-col',
            )}
        >
            <section
                aria-label="Glavna razina"
                {...movement.drop(null)}
                className={cx(
                    'rounded-md data-[tree-over]:bg-primary/10 data-[tree-over]:ring-1 data-[tree-over]:ring-primary',
                    movement.dragging?.parentId && 'border border-dashed px-1',
                )}
            >
                {!embedded && (
                    <button
                        type="button"
                        className="py-1 text-sm font-semibold @3xl/wiki:hidden"
                        aria-expanded={showAll}
                        onClick={() => setShowAll(!showAll)}
                    >
                        {movement.dragging?.parentId
                            ? 'Glavna razina'
                            : `${showAll ? '−' : '+'} Sadržaj · ${rows.length}`}
                    </button>
                )}
                <div
                    className={cx(
                        'mb-1 items-center justify-between text-xs font-medium text-muted-foreground',
                        embedded && 'flex',
                        !embedded && 'hidden @3xl/wiki:block',
                    )}
                >
                    {movement.dragging?.parentId
                        ? 'Glavna razina'
                        : `Sadržaj · ${rows.length}`}
                    {createLink?.()}
                    {onCreateRoot && (
                        <IconButton
                            title="Dodaj u glavni sadržaj"
                            size="xs"
                            onClick={onCreateRoot}
                        >
                            <Add className="size-4" />
                        </IconButton>
                    )}
                </div>
            </section>
            <div
                ref={viewport}
                className={cx(
                    embedded
                        ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain py-1'
                        : 'max-h-96 overflow-y-auto lg:max-h-[62vh] @3xl/wiki:block',
                    !showAll && 'hidden',
                )}
            >
                {branch(null)}
                {collection('project', 'Glavni zadaci')}
                {collection('social', 'Planovi objava')}
            </div>
            {movement.picker ? (
                <KnowledgeMovePicker
                    rows={rows}
                    source={movement.picker}
                    targets={movement.targets}
                    siblings={movement.siblings}
                    pending={movement.pending}
                    error={movement.error}
                    onClose={() => movement.pick()}
                    onMove={movement.move}
                />
            ) : movement.error ? (
                <p role="alert" className="text-sm text-red-600">
                    {movement.error}
                </p>
            ) : (
                <p
                    role="status"
                    className="text-xs text-muted-foreground empty:hidden"
                >
                    {movement.pending ? 'Premještanje…' : movement.notice}
                </p>
            )}
            {command && commands && (
                <KnowledgeTreeCommand
                    commands={commands}
                    action={command.action}
                    row={command.row}
                    close={(id) => {
                        setCommand(undefined);
                        setCopy(id);
                    }}
                />
            )}
            {copy && rows.some((row) => row.id === copy) && (
                <Link className="text-sm underline" href={`${base}/${copy}`}>
                    Otvori kopiju
                </Link>
            )}
        </nav>
    );
}
