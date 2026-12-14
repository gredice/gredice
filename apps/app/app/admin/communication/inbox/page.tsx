import { redirect } from 'next/navigation';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { emailListQuery } from '../emails/emailListQuery';

export default async function InboxPage({
    searchParams,
}: PageProps<'/admin/communication/inbox'>) {
    redirect(
        listHref(KnownPages.CommunicationEmails, {
            ...emailListQuery(await searchParams),
            compose: '1',
        }),
    );
}
