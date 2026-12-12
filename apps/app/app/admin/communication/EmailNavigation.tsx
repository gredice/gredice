import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { adminPages } from '../../../components/admin/navigation/adminPages';
import { listHref } from '../../../lib/utils/listQuery';
import type { emailListQuery } from './emails/emailListQuery';

export function EmailNavigation({
    current,
    query,
}: {
    current: 'CommunicationInbox' | 'CommunicationEmails';
    query?: ReturnType<typeof emailListQuery>;
}) {
    return (
        <nav aria-label="Email" className="flex flex-wrap gap-1">
            {[
                adminPages.CommunicationInbox,
                adminPages.CommunicationEmails,
            ].map(({ href, label }) => {
                const active = href === adminPages[current].href;
                return (
                    <Link
                        key={href}
                        href={listHref(href, query ?? {})}
                        aria-current={active ? 'page' : undefined}
                        className={cx(
                            'rounded-md px-3 py-2 text-sm font-medium hover:bg-muted',
                            active && 'bg-muted text-primary',
                        )}
                    >
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
