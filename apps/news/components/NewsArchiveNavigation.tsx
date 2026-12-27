import { GameCalendarIcon, GameJournalIcon } from '@gredice/ui/GameIcons';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

type NewsArchive = 'changelog' | 'news';

const newsArchives = [
    { href: '/', label: 'Sve objave', value: 'news' },
    {
        href: '/sto-je-novo',
        label: 'Tjedni pregledi',
        value: 'changelog',
    },
] satisfies { href: Route; label: string; value: NewsArchive }[];

export function NewsArchiveNavigation({
    active,
    children,
}: {
    active?: NewsArchive;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b pb-3 sm:gap-y-4 sm:pb-4">
            <nav aria-label="Vrsta objava">
                <ul className="flex flex-wrap gap-x-4 gap-y-2 sm:gap-x-6">
                    {newsArchives.map((archive) => {
                        const isActive = archive.value === active;

                        return (
                            <li key={archive.value}>
                                <Link
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`flex min-h-11 items-center gap-1.5 border-b-2 px-0.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                                        isActive
                                            ? 'border-brand text-foreground'
                                            : 'border-transparent text-muted-foreground hover:border-brand/30 hover:text-foreground'
                                    }`}
                                    href={archive.href}
                                    prefetch={false}
                                >
                                    {archive.value === 'news' ? (
                                        <GameJournalIcon
                                            aria-hidden
                                            className="size-7"
                                        />
                                    ) : (
                                        <GameCalendarIcon
                                            aria-hidden
                                            className="size-7"
                                        />
                                    )}
                                    {archive.label}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>
            {children}
        </div>
    );
}
