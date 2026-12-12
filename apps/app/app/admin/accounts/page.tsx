import { getAdminAccountList } from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Stack } from '@gredice/ui/Stack';
import { auth } from '../../../lib/auth/auth';
import { memberQuery, recordSearch } from '../../../lib/utils/recordSearch';
import {
    getTimeFilterRange,
    inTimeFilterRange,
} from '../../../lib/utils/timeFilters';
import { MemberListTools } from '../users/MemberListTools';
import { AccountsTable } from './AccountsTable';

export default async function AccountsPage({
    searchParams,
}: PageProps<'/admin/accounts'>) {
    await auth(['admin']);
    const query = memberQuery(await searchParams);
    const range = getTimeFilterRange(query.from || 'last-30-days');
    const search = recordSearch(query.q, query.role);
    // Only search across periods when we need a count for widening the search.
    const matches =
        query.q || query.role
            ? (await getAdminAccountList()).filter(search.matchesAccount)
            : await getAdminAccountList(range.fromDate, range.toDate);
    const accounts = matches.filter((account) =>
        inTimeFilterRange(account.createdAt, range),
    );

    return (
        <Stack spacing={4}>
            <MemberListTools
                accounts
                query={query}
                visible={accounts.length}
                matches={matches.length}
            />
            <Card>
                <CardOverflow>
                    <AccountsTable accounts={accounts} query={query} />
                </CardOverflow>
            </Card>
        </Stack>
    );
}
