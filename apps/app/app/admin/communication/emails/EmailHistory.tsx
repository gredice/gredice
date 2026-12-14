'use client';

import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowLeft, Clear, Inbox } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { EmailRows } from './EmailRows';
import type { EmailBatch } from './emailBatch';
import type { emailListQuery } from './emailListQuery';

const path = KnownPages.CommunicationEmails;

export function EmailHistory({
    query,
    expired,
    initial,
    loadOlder,
    selectedId,
    children,
}: {
    query: ReturnType<typeof emailListQuery>;
    expired: boolean;
    initial: EmailBatch;
    loadOlder: (beforeId: number) => Promise<EmailBatch | null>;
    selectedId?: number;
    children: ReactNode;
}) {
    const [closedId, setClosedId] = useState<number>();
    const [older, setOlder] = useState<EmailBatch[]>([]);
    const [error, setError] = useState<'expired' | 'retry'>();
    const pending = useRef(false);
    const end = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLElement>(null);
    const last = older.at(-1) ?? initial;
    const cursor = last.messages.at(-1)?.id;
    const activeId = selectedId ?? initial.messages[0]?.id;
    const closed = closedId === activeId;
    const filtered =
        query.search || query.status || query.view || query.page > 1;

    useEffect(() => {
        const target = end.current;
        if (!target || !cursor || !last.hasMore || error) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting || pending.current) return;
                pending.current = true;
                loadOlder(cursor)
                    .then((batch) => {
                        if (!batch) setError('expired');
                        else setOlder((current) => [...current, batch]);
                    })
                    .catch(() => setError('retry'))
                    .finally(() => {
                        pending.current = false;
                    });
            },
            { root: list.current, rootMargin: '0px 0px 400px' },
        );
        observer.observe(target);
        return () => observer.disconnect();
    }, [cursor, last.hasMore, error, loadOlder]);

    if (!activeId || expired)
        return (
            <div className="flex flex-col items-center gap-3 p-10 text-center">
                <Inbox className="size-7 text-muted-foreground" />
                <p className="text-sm">
                    {expired
                        ? 'Pretraga je istekla. Ponovite pretragu.'
                        : filtered
                          ? 'Nema poruka za odabrane filtre.'
                          : 'Još nema poslanih emailova.'}
                </p>
                {filtered && (
                    <Button size="sm" variant="outlined" href={path}>
                        Prikaži sve emailove
                    </Button>
                )}
            </div>
        );

    const batches = [initial, ...older];
    return (
        <div className="@container/history h-full min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
            <div
                className={cx(
                    'grid h-full min-w-0 grid-rows-1',
                    !closed &&
                        '@4xl/history:grid-cols-[minmax(0,59%)_minmax(0,1fr)]',
                )}
            >
                <section
                    aria-label="Popis emailova"
                    ref={list}
                    className={cx(
                        'min-w-0 overflow-y-auto overscroll-contain px-2 pb-2',
                        selectedId && 'hidden @4xl/history:block',
                    )}
                >
                    {batches.map((batch, i) => (
                        <EmailRows
                            key={
                                i === 0
                                    ? 'first'
                                    : batches[i - 1].messages.at(-1)?.id
                            }
                            messages={batch.messages}
                            previousDay={batches[i - 1]?.messages.at(-1)?.day}
                            query={query}
                            activeId={closed ? undefined : activeId}
                            onOpen={() => setClosedId(undefined)}
                        />
                    ))}
                    {last.hasMore && (
                        <div
                            ref={end}
                            className="p-2 text-center text-sm text-muted-foreground"
                        >
                            {error === 'expired' ? (
                                'Pretraga je istekla. Ponovite pretragu.'
                            ) : error === 'retry' ? (
                                <Button
                                    variant="plain"
                                    size="sm"
                                    onClick={() => setError(undefined)}
                                >
                                    Pokušaj ponovno
                                </Button>
                            ) : (
                                'Učitavanje starijih poruka…'
                            )}
                        </div>
                    )}
                </section>
                <div
                    key={activeId}
                    className={cx(
                        'relative min-w-0 @4xl/history:border-l',
                        !selectedId && 'hidden @4xl/history:block',
                        closed && '@4xl/history:hidden',
                    )}
                >
                    <div className="absolute top-2 right-2 z-10">
                        <IconButton
                            title="Natrag na popis"
                            className="@4xl/history:hidden"
                            href={listHref(path, query)}
                            size="sm"
                        >
                            <ArrowLeft className="size-4" />
                        </IconButton>
                        <IconButton
                            title="Zatvori pregled"
                            className="hidden @4xl/history:inline-flex"
                            onClick={() => setClosedId(activeId)}
                            size="sm"
                        >
                            <Clear className="size-4" />
                        </IconButton>
                    </div>
                    <div className="h-full overflow-y-auto overscroll-contain">
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
}
