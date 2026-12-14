import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { emailListQuery } from './emailListQuery';

let authorized = false;
let cookieValue: string | undefined;
mock.module('../../../../lib/auth/auth.ts', {
    exports: {
        auth: async (roles: string[]) => {
            assert.deepEqual(roles, ['admin']);
            if (!authorized) throw new Error('Unauthorized');
            return { user: { id: 'admin' } };
        },
    },
});
mock.module('next/headers', {
    exports: {
        cookies: async () => ({
            get: () => ({ value: cookieValue }),
            set: (_key: string, value: string) => {
                cookieValue = value;
            },
        }),
        headers: async () => new Headers({ host: 'app.gredice.com' }),
    },
});
mock.module('next/navigation', {
    exports: {
        redirect: (href: string) => {
            throw new Error(href);
        },
    },
});
const { readSearches, searchEmails, emailSearchTerm } = await import(
    './emailSearch'
);

test('only admins can submit private search terms and redirects contain no address', async () => {
    const form = new FormData();
    form.set('q', '  private@example.test ');
    form.set('view', 'manual');
    await assert.rejects(searchEmails(form), /Unauthorized/);
    assert.equal(cookieValue, undefined);
    authorized = true;
    await assert.rejects(searchEmails(form), (error: Error) => {
        const [item] = readSearches(cookieValue, 'admin');
        assert.equal(
            error.message,
            KnownPages.CommunicationEmails +
                '?search=' +
                item.id +
                '&view=manual',
        );
        return true;
    });
    const [item] = readSearches(cookieValue, 'admin');
    assert.equal(
        await emailSearchTerm('admin', item.id),
        'private@example.test',
    );
    assert.equal(await emailSearchTerm('other', item.id), undefined);
});

test('mail links carry a random search reference and never raw search text', () => {
    const search = crypto.randomUUID();
    const query = emailListQuery({
        page: '4',
        status: 'bounced',
        view: 'issues',
        q: 'private@example.test',
        search,
        message: '2',
        next: 'https://example.org',
    });
    assert.deepEqual(query, {
        page: 4,
        status: 'bounced',
        view: 'issues',
        search,
    });
    const href = listHref(KnownPages.CommunicationEmails, query);
    assert.deepEqual(
        emailListQuery(
            Object.fromEntries(
                new URL(href, 'https://example.org').searchParams,
            ),
        ),
        query,
    );
    assert.doesNotMatch(href, /message|next|private/);
});

test('rejects invalid filters and avoids conflicting delivery filters', () => {
    const query = emailListQuery({
        page: '-1',
        view: 'other',
        status: 'unknown',
        search: 'private@example.test',
    });
    assert.equal(
        listHref(KnownPages.CommunicationEmails, query),
        KnownPages.CommunicationEmails,
    );
    const issues = emailListQuery({ view: 'issues', status: 'sent' });
    assert.equal(issues.status, '');
});

test('searches are scoped to one admin, bounded, and expire independently', () => {
    const search = {
        id: crypto.randomUUID(),
        term: 'Ivana + vrt & berba',
        expires: Date.now() + 60_000,
    };
    const cookie = Buffer.from(
        JSON.stringify({
            userId: 'admin',
            searches: [
                { ...search, expires: Date.now() - 1 },
                { ...search, term: 1 },
                { ...search, term: '  Ivana + vrt & berba  ' },
                search,
            ],
        }),
    ).toString('base64url');
    assert.deepEqual(readSearches(cookie, 'admin'), [search]);
    assert.deepEqual(readSearches(cookie, 'another-admin'), []);
    assert.deepEqual(readSearches('broken', 'admin'), []);
});

test('combined mail views are canonical and reject incompatible delivery filters', () => {
    const query = emailListQuery({
        view: 'attachments,manual,unknown,manual,issues',
        status: 'sent',
    });
    assert.equal(query.view, 'manual,issues,attachments');
    assert.equal(query.status, '');
    assert.equal(
        emailListQuery({ view: query.view, status: 'failed' }).status,
        'failed',
    );
});
