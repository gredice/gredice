import { auth } from '../../../lib/auth/auth';
import type { ListSearchParams } from '../../../lib/utils/listQuery';
import { FinanceList } from '../billing/FinanceList';

export const dynamic = 'force-dynamic';

export default async function ShoppingCartsPage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);
    return <FinanceList kind="shopping-carts" params={await searchParams} />;
}
