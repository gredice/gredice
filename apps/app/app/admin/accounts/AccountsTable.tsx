import type { getAdminAccountList } from '@gredice/storage';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import Link from 'next/link';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { listHref } from '../../../lib/utils/listQuery';
import type { memberQuery } from '../../../lib/utils/recordSearch';
import { KnownPages } from '../../../src/KnownPages';
import { getUserRoleMeta } from '../users/userRoles';

export function AccountsTable({
    accounts,
    query,
}: {
    query: ReturnType<typeof memberQuery>;
    accounts: Awaited<ReturnType<typeof getAdminAccountList>>;
}) {
    if (!accounts.length) {
        return (
            <div className="p-4">
                <NoDataPlaceholder>Nema računa</NoDataPlaceholder>
            </div>
        );
    }

    return (
        <ul className="min-w-0 divide-y">
            {accounts.map((account) => (
                <li
                    key={account.id}
                    className="grid min-w-0 items-center gap-x-4 px-4 py-3 text-sm hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                >
                    <Link
                        prefetch={false}
                        href={listHref(KnownPages.Account(account.id), query)}
                        className="flex min-h-11 min-w-0 flex-col justify-center text-primary underline-offset-4 hover:underline"
                    >
                        <strong>Račun #{account.id.slice(0, 8)}</strong>
                        <span className="break-all font-mono text-xs text-muted-foreground">
                            {account.id}
                        </span>
                    </Link>
                    <div className="min-w-0">
                        {!account.accountUsers.length && (
                            <span className="text-muted-foreground">
                                Bez korisnika
                            </span>
                        )}
                        {account.accountUsers.map(({ user }) => (
                            <Link
                                prefetch={false}
                                key={user.id}
                                href={listHref(KnownPages.User(user.id), {
                                    ...query,
                                    list: 'accounts',
                                })}
                                className="flex min-h-11 flex-col justify-center break-all text-primary underline-offset-4 hover:underline"
                            >
                                <span>
                                    Korisnik ·{' '}
                                    {user.displayName || user.userName}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {user.displayName &&
                                        user.displayName !== user.userName &&
                                        `${user.userName} · `}
                                    {getUserRoleMeta(user.role).label}
                                </span>
                            </Link>
                        ))}
                    </div>
                    <span className="text-xs text-muted-foreground">
                        <LocalDateTime time={false}>
                            {account.createdAt}
                        </LocalDateTime>
                    </span>
                </li>
            ))}
        </ul>
    );
}
