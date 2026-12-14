import { getEmailMessage, getEmailMessages } from '@gredice/storage';
import { auth } from '../../../../lib/auth/auth';
import { listValue } from '../../../../lib/utils/listQuery';
import { parsePositiveIntegerRouteParam } from '../../../../src/routeParams';
import { EmailNavigation } from '../EmailNavigation';
import { EmailHistory } from './EmailHistory';
import { EmailReader } from './EmailReader';
import { emailListQuery } from './emailListQuery';
import { emailSearchTerm, searchEmails } from './emailSearch';

export const dynamic = 'force-dynamic';

const ITEMS_PER_PAGE = 50;

export default async function EmailsPage({
    searchParams,
}: PageProps<'/admin/communication/emails'>) {
    const { user } = await auth(['admin']);
    const params = await searchParams;
    const query = emailListQuery(params);
    const term = await emailSearchTerm(user.id, query.search);
    const requested = parsePositiveIntegerRouteParam(listValue(params.message));
    const result =
        term === undefined
            ? []
            : await getEmailMessages({
                  q: term,
                  ...query,
                  limit: ITEMS_PER_PAGE + 1,
                  offset: (query.page - 1) * ITEMS_PER_PAGE,
              });
    const messages = result.slice(0, ITEMS_PER_PAGE);
    const selected = messages.find((message) => message.id === requested);
    const active = selected ?? messages[0];
    const email = active && (await getEmailMessage(active.id));
    return (
        <div className="min-w-0 space-y-4">
            <h1 className="sr-only">Poslani emailovi</h1>
            <EmailNavigation current="CommunicationEmails" query={query} />
            <EmailHistory
                query={query}
                term={term}
                searchAction={searchEmails}
                messages={messages}
                hasMore={result.length > ITEMS_PER_PAGE}
                selectedId={selected?.id}
            >
                {email?.provider === 'acs' ? (
                    <EmailReader key={email.id} email={email} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Poruka više nije dostupna.
                    </p>
                )}
            </EmailHistory>
        </div>
    );
}
