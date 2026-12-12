import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Bell, Check, Inbox } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useState } from 'react';
import type { useKnowledgeInbox } from './useKnowledgeInbox';

const filters = [
    ['all', 'Sve'],
    ['unread', 'Nepročitano'],
    ['mentions', 'Spominjanja'],
    ['reply', 'Odgovori'],
    ['assignment', 'Zaduženja'],
    ['discussion', 'Razgovori'],
] as const;
const labels = {
    mention: 'Spominjanje u komentaru',
    page: 'Spominjanje na stranici',
    assignment: 'Zaduženje',
    reply: 'Odgovor',
    discussion: 'Razgovor',
};
const date = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    dateStyle: 'medium',
    timeStyle: 'short',
});

export function KnowledgeInbox({
    base,
    inbox,
}: {
    base: '/knowledge' | '/admin/knowledge';
    inbox: ReturnType<typeof useKnowledgeInbox>;
}) {
    const [filter, setFilter] = useState<string>('all');
    const { notices, read, mark, busy, failed, refresh } = inbox;
    const shown = notices?.filter((n) => {
        if (filter === 'all') return true;
        if (filter === 'unread') return !read.has(n.key);
        if (filter === 'mentions')
            return n.reason === 'page' || n.reason === 'mention';
        if (filter === 'discussion') return !!n.commentId;
        return filter === n.reason;
    });
    return (
        <section
            aria-label="Za mene"
            className="mx-auto max-w-4xl space-y-4 pb-8"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                    <Inbox className="size-5" />
                    Za mene
                </h2>
                <div className="flex flex-wrap gap-1">
                    <Button
                        size="sm"
                        variant="plain"
                        disabled={busy}
                        onClick={() => void refresh()}
                    >
                        Osvježi
                    </Button>
                    <Button
                        size="sm"
                        variant="outlined"
                        disabled={!shown?.some((n) => !read.has(n.key))}
                        onClick={() => mark(shown?.map((n) => n.key) ?? [])}
                    >
                        Označi prikazano pročitanim
                    </Button>
                </div>
            </div>
            <fieldset
                className="flex flex-wrap gap-1"
                aria-label="Prikaži obavijesti"
            >
                {filters.map(([id, label]) => (
                    <Button
                        key={id}
                        size="sm"
                        variant={filter === id ? 'solid' : 'plain'}
                        aria-pressed={filter === id}
                        onClick={() => setFilter(id)}
                    >
                        {label}
                    </Button>
                ))}
            </fieldset>
            {failed ? (
                <p role="alert">Obavijesti nisu dostupne. Pokušajte ponovno.</p>
            ) : !shown ? (
                <p role="status">Učitavanje obavijesti…</p>
            ) : !shown.length ? (
                <p role="status" className="text-sm text-muted-foreground">
                    Nema obavijesti za ovaj prikaz.
                </p>
            ) : (
                <ul className="divide-y border-y">
                    {shown.map((n) => {
                        const seen = read.has(n.key);
                        const suffix = n.commentId
                            ? '?comment=' +
                              n.commentId +
                              '#komentar-' +
                              n.commentId
                            : n.reason === 'page'
                              ? '?mention=me'
                              : '';
                        return (
                            <li
                                key={n.key}
                                className="flex items-center gap-2 hover:bg-muted/40"
                            >
                                <Link
                                    href={`${base}/${n.itemId}${suffix}`}
                                    prefetch={false}
                                    onNavigate={() => mark([n.key])}
                                    className="flex min-w-0 flex-1 items-start gap-3 p-3"
                                >
                                    <span
                                        role="img"
                                        className={cx(
                                            'mt-1.5 size-2 shrink-0 rounded-full',
                                            !seen && 'bg-primary',
                                        )}
                                        aria-label={
                                            seen ? 'Pročitano' : 'Nepročitano'
                                        }
                                    />
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                                            <span>
                                                {labels[n.reason]} · {n.section}
                                            </span>
                                            <time dateTime={n.at.toISOString()}>
                                                {date.format(n.at)}
                                            </time>
                                        </div>
                                        <div
                                            className={cx(
                                                'break-words',
                                                !seen && 'font-semibold',
                                            )}
                                        >
                                            {n.title}
                                        </div>
                                        {n.excerpt && (
                                            <p className="line-clamp-2 break-words text-sm text-muted-foreground">
                                                {n.excerpt}
                                            </p>
                                        )}
                                    </div>
                                </Link>
                                <IconButton
                                    title={
                                        seen
                                            ? 'Označi nepročitanim'
                                            : 'Označi pročitanim'
                                    }
                                    size="sm"
                                    onClick={() => mark([n.key], !seen)}
                                >
                                    {seen ? (
                                        <Bell className="size-4" />
                                    ) : (
                                        <Check className="size-4" />
                                    )}
                                </IconButton>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
