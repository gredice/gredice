import { getEmailMessage, getEmailMessages } from '@gredice/storage';
import { AdminPageHeader } from '../../../../components/admin/navigation/AdminPageHeader';
import { auth } from '../../../../lib/auth/auth';
import { listHref, listValue } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { parsePositiveIntegerRouteParam } from '../../../../src/routeParams';
import { EmailComposerLoader } from '../inbox/EmailComposerLoader';
import { EmailFilters } from './EmailFilters';
import { EmailHistory } from './EmailHistory';
import { EmailReader } from './EmailReader';
import { EmailWorkspace } from './EmailWorkspace';
import { emailRow } from './emailBatch';
import { emailListQuery, emailViews } from './emailListQuery';
import { emailSearchTerm, searchEmails } from './emailSearch';

export const dynamic = 'force-dynamic';

const batchSize = 50;
type Query = ReturnType<typeof emailListQuery>;

function filters(query: Query, q: string) {
    return { q, status: query.status, view: emailViews(query.view) };
}

async function batch(query: Query, term: string, beforeId?: number) {
    const rows = await getEmailMessages({
        ...filters(query, term),
        limit: batchSize + 1,
        beforeId,
        // Existing bookmarks can still start partway through the log.
        offset: beforeId ? 0 : (query.page - 1) * batchSize,
    });
    return {
        messages: rows.slice(0, batchSize).map(emailRow),
        hasMore: rows.length > batchSize,
    };
}

export default async function EmailsPage({
    searchParams,
}: PageProps<'/admin/communication/emails'>) {
    const { user } = await auth(['admin']);
    const params = await searchParams;
    const query = emailListQuery(params);
    const term = await emailSearchTerm(user.id, query.search);
    const requested = parsePositiveIntegerRouteParam(listValue(params.message));
    const initial =
        term === undefined
            ? { messages: [], hasMore: false }
            : await batch(query, term);
    let selected = initial.messages.find(({ id }) => id === requested);
    // The selected row may have been appended by infinite scrolling.
    if (
        !selected &&
        requested &&
        requested <= 2147483647 &&
        term !== undefined
    ) {
        const [match] = await getEmailMessages({
            ...filters(query, term),
            id: requested,
            limit: 1,
        });
        if (match) selected = emailRow(match);
    }
    const active = selected ?? initial.messages[0];
    const email = active && (await getEmailMessage(active.id));

    async function loadOlder(beforeId: number) {
        'use server';
        const { user } = await auth(['admin']);
        if (
            !Number.isSafeInteger(beforeId) ||
            beforeId < 1 ||
            beforeId > 2147483647
        )
            throw new Error('Invalid email cursor');
        const term = await emailSearchTerm(user.id, query.search);
        return term === undefined ? null : batch(query, term, beforeId);
    }

    return (
        <>
            <AdminPageHeader
                heading="Email"
                actions={
                    <EmailFilters
                        query={query}
                        term={term ?? ''}
                        searchAction={searchEmails}
                    />
                }
            />
            <EmailWorkspace
                composer={
                    <EmailComposerLoader
                        compose={listValue(params.compose) === '1'}
                    />
                }
            >
                <EmailHistory
                    key={listHref(KnownPages.CommunicationEmails, {
                        ...query,
                        cursor: initial.messages.at(-1)?.id ?? 0,
                    })}
                    query={query}
                    expired={term === undefined}
                    initial={initial}
                    loadOlder={loadOlder}
                    selectedId={selected?.id}
                >
                    {email?.provider === 'acs' ? (
                        <EmailReader
                            key={email.id}
                            email={email}
                            query={query}
                        />
                    ) : (
                        <p className="p-4 text-sm text-muted-foreground">
                            Poruka više nije dostupna.
                        </p>
                    )}
                </EmailHistory>
            </EmailWorkspace>
        </>
    );
}
