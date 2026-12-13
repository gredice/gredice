'use client';

import { Edit, FileText, Send } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { adminPages } from '../../../components/admin/navigation/adminPages';
import { listHref } from '../../../lib/utils/listQuery';
import { useHasEmailDraft } from './EmailDraftProvider';
import type { emailListQuery } from './emails/emailListQuery';

export function EmailNavigation({
    current,
    query,
}: {
    current: 'CommunicationInbox' | 'CommunicationEmails';
    query?: ReturnType<typeof emailListQuery>;
}) {
    const resume = useHasEmailDraft() && current === 'CommunicationEmails';
    const ComposeIcon = resume ? FileText : Edit;
    return (
        <nav
            aria-label="Email"
            className="inline-flex w-fit max-w-full gap-1 rounded-xl bg-muted p-1 text-sm font-medium"
        >
            {[
                {
                    ...adminPages.CommunicationInbox,
                    icon: ComposeIcon,
                    label: resume
                        ? 'Nastavi skicu'
                        : adminPages.CommunicationInbox.label,
                },
                { ...adminPages.CommunicationEmails, icon: Send },
            ].map(({ href, label, icon: Icon }) => {
                const active = href === adminPages[current].href;
                return (
                    <Link
                        key={href}
                        href={listHref(href, query ?? {})}
                        aria-current={active ? 'page' : undefined}
                        className={cx(
                            'flex items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-center transition-colors sm:px-4',
                            active
                                ? 'bg-card text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Icon className="size-4 shrink-0" />
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
