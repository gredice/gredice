import Link from 'next/link';
import { ListSearch } from '../../../components/admin/ListSearch';
import { listHref } from '../../../lib/utils/listQuery';
import type { memberQuery } from '../../../lib/utils/recordSearch';
import { KnownPages } from '../../../src/KnownPages';
import { UsersFilters } from './UsersFilters';

export function MemberListTools({
    accounts = false,
    query,
    visible,
    matches,
}: {
    accounts?: boolean;
    query: ReturnType<typeof memberQuery>;
    visible: number;
    matches: number;
}) {
    const path = accounts ? KnownPages.Accounts : KnownPages.Users;
    const searching = Boolean(query.q || query.role);
    const widen = searching && matches > visible;
    const empty = !visible && (searching || query.from !== 'all');
    return (
        <div className="flex flex-wrap items-center gap-3">
            <ListSearch placeholder="Ime, korisničko ime ili ID" />
            <UsersFilters />
            <span role="status" className="text-sm text-muted-foreground">
                {accounts ? 'Računi' : 'Korisnici'}: {visible}
            </span>
            {(widen || empty) && (
                <Link
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
                    href={listHref(
                        path,
                        widen ? { ...query, from: 'all' } : { from: 'all' },
                    )}
                >
                    {widen
                        ? `Traži u svim razdobljima (${matches})`
                        : accounts
                          ? 'Prikaži sve račune'
                          : 'Prikaži sve korisnike'}
                </Link>
            )}
        </div>
    );
}
