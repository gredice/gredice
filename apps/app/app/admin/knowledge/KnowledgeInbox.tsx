'use client';

import type { KnowledgeNotice } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Inbox } from '@gredice/ui/icons';
import Link from 'next/link';
import { useState } from 'react';

const filters = [
    ['all', 'Sve'],
    ['mentioned', 'Spominjanja'],
    ['assigned', 'Zaduženja'],
] as const;
const date = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    dateStyle: 'medium',
    timeStyle: 'short',
});

export function KnowledgeInbox({
    base,
    notices,
}: {
    base: '/knowledge' | '/admin/knowledge';
    notices: KnowledgeNotice[];
}) {
    const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
    const shown = notices.filter((item) => filter === 'all' || item[filter]);
    return (
        <section aria-label="Za mene" className="mx-auto max-w-4xl space-y-4">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
                <Inbox className="size-5" />
                Za mene · {shown.length}
            </h2>
            <fieldset
                className="flex flex-wrap gap-1"
                aria-label="Prikaži zapise"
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
            {!shown.length ? (
                <p role="status" className="text-sm text-muted-foreground">
                    Nema zapisa za ovaj prikaz.
                </p>
            ) : (
                <ul className="divide-y border-y">
                    {shown.map((item) => (
                        <li key={item.itemId}>
                            <Link
                                href={`${base}/${item.itemId}${item.mentioned ? '?mention=me' : ''}`}
                                prefetch={false}
                                className="block space-y-1 rounded p-3 hover:bg-muted/40"
                            >
                                <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                                    <span>
                                        {[
                                            item.mentioned &&
                                                'Spominjanje na stranici',
                                            item.assigned && 'Zaduženje',
                                            item.section,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                    <time dateTime={item.at.toISOString()}>
                                        {date.format(item.at)}
                                    </time>
                                </div>
                                <div className="break-words font-medium">
                                    {item.title}
                                </div>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
