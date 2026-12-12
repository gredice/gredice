'use client';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import Link from 'next/link';
import { type KeyboardEvent, useRef, useState, useTransition } from 'react';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import type { searchKnowledge } from './actions';
import { kindLabels, type Summary } from './knowledgeModel';

export function KnowledgeSearch({
    base,
    searchAction,
    quickRows,
    onOpen,
}: {
    base: '/admin/knowledge' | '/knowledge';
    searchAction: typeof searchKnowledge;
    quickRows?: Summary[];
    onOpen?: () => void;
}) {
    const [query, setQuery] = useState('');
    const root = useRef<HTMLDivElement>(null);
    function navigate(event: KeyboardEvent<HTMLAnchorElement>) {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const links = Array.from(root.current?.querySelectorAll('a') ?? []);
        const index = links.indexOf(event.currentTarget);
        if (index < 0) return;
        event.preventDefault();
        const target = links[index + (event.key === 'ArrowDown' ? 1 : -1)];
        (target ?? root.current?.querySelector('input'))?.focus();
    }
    const normalized = normalizeAdminNavSearch(query.trim());
    const [results, setResults] =
        useState<Awaited<ReturnType<typeof searchKnowledge>>>();
    const [error, setError] = useState(false);
    const [pending, start] = useTransition();
    const quickMatches =
        quickRows && !results && query.trim()
            ? quickRows
                  .filter((row) =>
                      normalizeAdminNavSearch(row.title).includes(normalized),
                  )
                  .slice(0, 8)
            : [];
    function change(next: string) {
        setQuery(next);
        setError(false);
        setResults(undefined);
    }
    return (
        <div className="space-y-2" ref={root}>
            <form
                method="post"
                className="flex min-w-0 flex-wrap gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (pending || !query.trim()) return;
                    setError(false);
                    start(async () => {
                        try {
                            setResults(await searchAction(query.trim()));
                        } catch {
                            setError(true);
                        }
                    });
                }}
            >
                <div className="min-w-32 flex-1">
                    <Input
                        type="search"
                        fullWidth
                        maxLength={200}
                        aria-label="Pretraži sve prostore"
                        placeholder="Naslov, sadržaj ili oznaka…"
                        value={query}
                        disabled={pending}
                        onChange={(event) => change(event.target.value)}
                        onKeyDown={(event) => {
                            if (
                                event.key !== 'ArrowDown' &&
                                event.key !== 'ArrowUp'
                            )
                                return;
                            const links = root.current?.querySelectorAll('a');
                            const link =
                                links?.[
                                    event.key === 'ArrowDown'
                                        ? 0
                                        : links.length - 1
                                ];
                            if (link) {
                                event.preventDefault();
                                link.focus();
                            }
                        }}
                    />
                </div>
                <Button
                    type="submit"
                    variant="outlined"
                    disabled={pending || !query.trim()}
                >
                    {pending ? 'Pretraživanje…' : 'Pretraži'}
                </Button>
                {results && !quickRows && (
                    <Button
                        type="button"
                        variant="plain"
                        disabled={pending}
                        onClick={() => change('')}
                    >
                        Zatvori
                    </Button>
                )}
            </form>
            {quickMatches.length > 0 && (
                <section>
                    <h3 className="text-sm text-muted-foreground">
                        U ovom prostoru
                    </h3>
                    <ul className="max-h-80 overflow-y-auto">
                        {quickMatches.map((row) => (
                            <li key={row.id}>
                                <Link
                                    prefetch={false}
                                    href={`${base}/${row.id}`}
                                    onKeyDown={navigate}
                                    onNavigate={onOpen}
                                    className="block rounded p-2 text-sm hover:bg-muted focus:bg-muted [overflow-wrap:anywhere]"
                                >
                                    {row.icon} {row.title}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {error && (
                <p role="alert">Pretraga nije uspjela. Pokušajte ponovno.</p>
            )}
            {results && (
                <section className="rounded-lg border p-3">
                    <h2 className="text-sm font-semibold" aria-live="polite">
                        Rezultati pretrage · {results.length}
                    </h2>
                    <ul className="max-h-80 divide-y overflow-y-auto">
                        {results.map((row) => (
                            <li key={row.id}>
                                <Link
                                    prefetch={false}
                                    href={`${base}/${row.id}`}
                                    onKeyDown={navigate}
                                    onNavigate={onOpen}
                                    className="block rounded py-2 hover:bg-muted [overflow-wrap:anywhere]"
                                >
                                    {row.title}
                                    <div className="text-xs text-muted-foreground">
                                        {[
                                            row.section,
                                            kindLabels[row.kind],
                                            ...row.tags,
                                        ].join(' · ')}
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
