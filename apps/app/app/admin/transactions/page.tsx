import { auth } from '../../../lib/auth/auth';
import type { ListSearchParams } from '../../../lib/utils/listQuery';
import { FinanceList } from '../billing/FinanceList';

export const dynamic = 'force-dynamic';

export default async function TransactionsPage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);
    return <FinanceList kind="transactions" params={await searchParams} />;
}
