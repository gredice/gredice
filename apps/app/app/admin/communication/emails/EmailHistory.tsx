import type { EmailMessageSummary } from '@gredice/storage';
import { Avatar } from '@gredice/ui/Avatar';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import {
    ArrowLeft,
    ExternalLink,
    Inbox,
    Left,
    Navigate,
    Paperclip,
} from '@gredice/ui/icons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { isEmailAddress } from '../inbox/emailForm';
import { EmailFilters } from './EmailFilters';
import { EmailFollowUp } from './EmailFollowUp';
import { getStatusMetadata } from './EmailStatusBadge';
import type { emailListQuery } from './emailListQuery';

const statusDots = {
    queued: 'bg-slate-400',
    sending: 'bg-blue-500',
    sent: 'bg-emerald-500',
    failed: 'bg-red-500',
    bounced: 'bg-amber-500',
};

export function EmailHistory({
    query,
    term,
    searchAction,
    messages,
    hasMore,
    selectedId,
    children,
}: {
    query: ReturnType<typeof emailListQuery>;
    term: string | undefined;
    searchAction: (data: FormData) => Promise<void>;
    messages: EmailMessageSummary[];
    hasMore: boolean;
    selectedId?: number;
    children: ReactNode;
}) {
    const path = KnownPages.CommunicationEmails;
    const active =
        messages.find((message) => message.id === selectedId) ?? messages[0];
    const address =
        active?.recipients.to.length === 1
            ? active.recipients.to[0].address
            : undefined;
    const filtered =
        query.search || query.status || query.view || query.page > 1;
    return (
        <div className="@container/history min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className={cx(selectedId && 'hidden @4xl/history:block')}>
                <EmailFilters
                    query={query}
                    term={term ?? ''}
                    searchAction={searchAction}
                />
            </div>
            {!active ? (
                <div className="flex flex-col items-center gap-3 p-10 text-center">
                    <Inbox className="size-7 text-muted-foreground" />
                    <p className="text-sm">
                        {term === undefined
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
            ) : (
                <div className="grid min-w-0 @4xl/history:h-[max(34rem,calc(100dvh-15rem))] @4xl/history:grid-cols-[minmax(19rem,34%)_minmax(0,1fr)]">
                    <section
                        aria-label="Popis emailova"
                        className={cx(
                            'min-h-0 min-w-0 flex-col @4xl/history:border-r',
                            selectedId ? 'hidden @4xl/history:flex' : 'flex',
                        )}
                    >
                        <ul
                            className="min-h-0 flex-1 divide-y overflow-y-auto"
                            key={listHref(path, query)}
                        >
                            {messages.map((message) => {
                                const contact = message.recipients.to[0];
                                const name =
                                    contact?.displayName ||
                                    contact?.address ||
                                    'Bez primatelja';
                                const selected = message.id === active.id;
                                return (
                                    <li key={message.id}>
                                        <Link
                                            prefetch={false}
                                            aria-current={
                                                selected ? 'true' : undefined
                                            }
                                            href={listHref(path, {
                                                ...query,
                                                message: message.id,
                                            })}
                                            className={cx(
                                                'flex items-start gap-3 border-l-[3px] border-transparent px-3 py-3.5 text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                                                selected &&
                                                    '@4xl/history:border-l-emerald-600 @4xl/history:bg-emerald-50/75 @4xl/history:dark:bg-emerald-950/30',
                                            )}
                                        >
                                            <Avatar
                                                aria-hidden
                                                className="size-8 border-none font-medium"
                                            >
                                                {name[0].toUpperCase()}
                                            </Avatar>
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        title={contact?.address}
                                                        className="min-w-0 flex-1 truncate font-medium"
                                                    >
                                                        {name}
                                                    </span>
                                                    {message.recipients.to
                                                        .length > 1 && (
                                                        <span className="text-xs text-muted-foreground">
                                                            +
                                                            {message.recipients
                                                                .to.length - 1}
                                                        </span>
                                                    )}
                                                    <LocalDateTime
                                                        className="shrink-0 text-xs tabular-nums text-muted-foreground"
                                                        format={{
                                                            day: 'numeric',
                                                            month: 'numeric',
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                        }}
                                                    >
                                                        {message.sentAt ??
                                                            message.createdAt}
                                                    </LocalDateTime>
                                                </div>
                                                <div
                                                    className="truncate"
                                                    title={message.subject}
                                                >
                                                    {message.subject ||
                                                        `Email #${message.id}`}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                    <span
                                                        className={cx(
                                                            'size-1.5 shrink-0 rounded-full',
                                                            statusDots[
                                                                message.status
                                                            ],
                                                        )}
                                                    />
                                                    {
                                                        getStatusMetadata(
                                                            message.status,
                                                        ).label
                                                    }
                                                    <span className="truncate">
                                                        {message.messageType ===
                                                        'admin-manual'
                                                            ? '· Ručno'
                                                            : message.templateName &&
                                                              `· ${message.templateName}`}
                                                    </span>
                                                    {message.attachmentCount >
                                                        0 && (
                                                        <span className="ml-auto flex items-center gap-1">
                                                            <Paperclip className="size-3.5" />
                                                            <span className="sr-only">
                                                                Prilozi
                                                            </span>
                                                            {
                                                                message.attachmentCount
                                                            }
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                        {(query.page > 1 || hasMore) && (
                            <nav
                                aria-label="Stranice emailova"
                                className="flex items-center justify-between border-t p-2 text-sm text-muted-foreground"
                            >
                                <IconButton
                                    title="Prethodna stranica"
                                    disabled={query.page <= 1}
                                    href={listHref(path, {
                                        ...query,
                                        page: Math.max(1, query.page - 1),
                                    })}
                                >
                                    <Left className="size-4" />
                                </IconButton>
                                <span>Stranica {query.page}</span>
                                <IconButton
                                    title="Sljedeća stranica"
                                    disabled={!hasMore}
                                    href={listHref(path, {
                                        ...query,
                                        page: query.page + 1,
                                    })}
                                >
                                    <Navigate className="size-4" />
                                </IconButton>
                            </nav>
                        )}
                    </section>
                    <div
                        className={cx(
                            'min-w-0 p-4 @4xl/history:overflow-y-auto @5xl/history:p-6',
                            !selectedId && 'hidden @4xl/history:block',
                        )}
                        key={active.id}
                    >
                        <div className="mb-5 flex flex-wrap items-center gap-2">
                            <IconButton
                                title="Natrag na popis"
                                className="@4xl/history:hidden"
                                href={listHref(path, query)}
                                size="sm"
                            >
                                <ArrowLeft className="size-4" />
                            </IconButton>
                            {address && isEmailAddress(address) && (
                                <EmailFollowUp
                                    address={address}
                                    query={query}
                                />
                            )}
                            <Button
                                size="sm"
                                className="ml-auto"
                                variant="plain"
                                href={listHref(
                                    KnownPages.CommunicationEmail(active.id),
                                    query,
                                )}
                                endDecorator={
                                    <ExternalLink className="size-3.5" />
                                }
                            >
                                Detalji slanja
                            </Button>
                        </div>
                        {children}
                    </div>
                </div>
            )}
        </div>
    );
}
