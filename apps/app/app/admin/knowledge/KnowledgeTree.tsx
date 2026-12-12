'use client';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useState } from 'react';
import { ancestors, type Summary } from './knowledgeModel';

export function KnowledgeTree({
    rows,
    selected,
    base,
}: {
    rows: Summary[];
    selected?: string;
    base: '/admin/knowledge' | '/knowledge';
}) {
    const path = ancestors(rows, selected);
    const trail = new Set(path.map((r) => r.id));
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [showAll, setShowAll] = useState(false);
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
                    {open ? '−' : '+'} {label} · {count}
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
                    return (
                        <li key={row.id} className="min-w-0">
                            <div
                                className={cx(
                                    'flex items-start rounded-md text-sm hover:bg-muted',
                                    selected === row.id &&
                                        'bg-accent text-accent-foreground font-semibold',
                                )}
                            >
                                {count && (
                                    <button
                                        type="button"
                                        className="shrink-0 rounded px-2 py-1 hover:bg-secondary"
                                        aria-label={`Podstranice · ${row.title}`}
                                        aria-expanded={open}
                                        onClick={() =>
                                            setExpanded((old) => ({
                                                ...old,
                                                [row.id]: !open,
                                            }))
                                        }
                                    >
                                        {open ? '−' : '+'}
                                    </button>
                                )}
                                <Link
                                    href={`${base}/${row.id}`}
                                    prefetch={false}
                                    aria-current={
                                        row.id === selected ? 'page' : undefined
                                    }
                                    className={cx(
                                        'grow px-1.5 py-1 hover:underline [overflow-wrap:anywhere]',
                                        !count && 'pl-6',
                                    )}
                                >
                                    {row.title}{' '}
                                    {count && (
                                        <span className="font-normal text-muted-foreground">
                                            {count}
                                        </span>
                                    )}
                                </Link>
                            </div>
                            {open && branch(row.id)}
                        </li>
                    );
                })}
            </ul>
        );
    }
    return (
        <nav aria-label="Stranice prostora" className="min-w-0 border-t pt-2">
            <button
                type="button"
                className="py-1 text-sm font-semibold @3xl/wiki:hidden"
                aria-expanded={showAll}
                onClick={() => setShowAll(!showAll)}
            >
                {showAll ? '−' : '+'} Sadržaj · {rows.length}
            </button>
            <div className="mb-1 hidden text-sm font-semibold @3xl/wiki:block">
                Sadržaj · {rows.length}
            </div>
            <div
                className={cx(
                    'max-h-96 overflow-y-auto lg:max-h-[62vh] @3xl/wiki:block',
                    !showAll && 'hidden',
                )}
            >
                {branch(null)}
                {collection('project', 'Glavni zadaci')}
                {collection('social', 'Planovi objava')}
            </div>
        </nav>
    );
}
