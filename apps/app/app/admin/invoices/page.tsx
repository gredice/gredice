import { IconButton } from '@gredice/ui/IconButton';
import { Add } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { AdminPageHeader } from '../../../components/admin/navigation';
import { auth } from '../../../lib/auth/auth';
import type { ListSearchParams } from '../../../lib/utils/listQuery';
import { KnownPages } from '../../../src/KnownPages';
import { FinanceList } from '../billing/FinanceList';

export const dynamic = 'force-dynamic';

export default async function InvoicesPage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);

    return (
        <Stack spacing={4}>
            <AdminPageHeader
                actions={
                    <IconButton
                        aria-label="Nova ponuda"
                        href={KnownPages.CreateInvoice}
                        title="Nova ponuda"
                        variant="solid"
                    >
                        <Add className="size-5" />
                    </IconButton>
                }
            />
            <FinanceList kind="invoices" params={await searchParams} />
        </Stack>
    );
}
