import { Avatar } from '@gredice/ui/Avatar';
import { Error as Failed, Paperclip } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import type { EmailRow } from './emailBatch';
import type { emailListQuery } from './emailListQuery';
import { emailStatusLabels } from './emailPresentation';

export function EmailRows({
    messages,
    previousDay,
    query,
    activeId,
    onOpen,
}: {
    messages: EmailRow[];
    previousDay?: string;
    query: ReturnType<typeof emailListQuery>;
    activeId?: number;
    onOpen: () => void;
}) {
    const list = useRef<HTMLUListElement>(null);
    const [height, setHeight] = useState<number>();
    // Window whole batches, preserving the measured space and keyboard focus.
    useEffect(() => {
        const element = list.current;
        if (!element) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) setHeight(undefined);
                else if (
                    entry.boundingClientRect.height &&
                    !element.contains(document.activeElement)
                )
                    setHeight(entry.boundingClientRect.height);
            },
            { root: element.parentElement, rootMargin: '100% 0px' },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return (
        <ul ref={list} style={{ height }}>
            {height === undefined &&
                messages.map((message, index) => {
                    const previous = messages[index - 1]?.day ?? previousDay;
                    const current = message.id === activeId;
                    const label = emailStatusLabels[message.status];
                    return (
                        <li key={message.id}>
                            {previous !== message.day && (
                                <h2 className="flex h-9 items-center gap-3 px-3 text-xs font-medium text-muted-foreground">
                                    {message.day}
                                    <span className="h-px grow bg-border/60" />
                                </h2>
                            )}
                            <Link
                                prefetch={false}
                                scroll={false}
                                onNavigate={onOpen}
                                aria-current={current ? 'true' : undefined}
                                href={listHref(KnownPages.CommunicationEmails, {
                                    ...query,
                                    message: message.id,
                                })}
                                className={cx(
                                    'relative flex h-10 items-center gap-2 rounded-xl px-2 text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @lg/history:px-3',
                                    current &&
                                        '@4xl/history:bg-emerald-50 @4xl/history:dark:bg-emerald-950/60',
                                )}
                            >
                                <span
                                    className="grid w-3 shrink-0 place-items-center"
                                    title={label}
                                >
                                    <span className="sr-only">{label}</span>
                                    {message.status === 'failed' ||
                                    message.status === 'bounced' ? (
                                        <Failed className="size-3.5 text-red-600" />
                                    ) : (
                                        <span
                                            className={cx(
                                                'size-1.5 rounded-full',
                                                message.status === 'sent'
                                                    ? 'bg-emerald-500'
                                                    : message.status ===
                                                        'sending'
                                                      ? 'bg-blue-500'
                                                      : 'bg-slate-400',
                                            )}
                                        />
                                    )}
                                </span>
                                <Avatar
                                    aria-hidden
                                    className={cx(
                                        'hidden size-6 shrink-0 border-none text-xs font-medium @sm/history:flex',
                                        current &&
                                            'bg-emerald-100 text-emerald-900',
                                    )}
                                >
                                    {message.name[0].toUpperCase()}
                                </Avatar>
                                <span className="flex w-[34%] min-w-0 items-center gap-1 font-medium">
                                    <span
                                        className="truncate"
                                        title={message.address}
                                    >
                                        {message.name}
                                    </span>
                                    {message.extra > 0 && (
                                        <span className="text-xs text-muted-foreground">
                                            +{message.extra}
                                        </span>
                                    )}
                                </span>
                                <span
                                    className="min-w-0 flex-1 truncate"
                                    title={message.subject}
                                >
                                    {message.subject || `Email #${message.id}`}
                                </span>
                                {message.attachmentCount > 0 && (
                                    <span
                                        title={`Prilozi (${message.attachmentCount})`}
                                    >
                                        <Paperclip className="size-3.5 text-muted-foreground" />
                                        <span className="sr-only">
                                            Prilozi {message.attachmentCount}
                                        </span>
                                    </span>
                                )}
                                <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                                    {message.time}
                                </span>
                                <span className="sr-only">
                                    – {message.day}
                                    {message.subject &&
                                        ` · Email #${message.id}`}
                                </span>
                            </Link>
                        </li>
                    );
                })}
        </ul>
    );
}
