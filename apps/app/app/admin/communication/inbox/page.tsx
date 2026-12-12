import { Stack } from '@gredice/ui/Stack';
import { EmailNavigation } from '../EmailNavigation';
import { emailListQuery } from '../emails/emailListQuery';
import { EmailsList } from './EmailsList';

export default async function InboxPage({
    searchParams,
}: PageProps<'/admin/communication/inbox'>) {
    const query = emailListQuery(await searchParams);
    return (
        <Stack spacing={4}>
            <EmailNavigation current="CommunicationInbox" query={query} />
            <EmailsList />
        </Stack>
    );
}
