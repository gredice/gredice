import assert from 'node:assert/strict';
import test from 'node:test';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { emailListQuery } from './emailListQuery';

test('mail search keeps supported fields across navigation, including symbols', () => {
    const query = emailListQuery({
        page: '4',
        status: 'bounced',
        view: 'issues',
        q: '  Ivana + vrt & berba  ',
        message: '2',
        next: 'https://example.org',
    });
    assert.deepEqual(query, {
        page: 4,
        status: 'bounced',
        view: 'issues',
        q: 'Ivana + vrt & berba',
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
    assert.doesNotMatch(href, /message|next/);
});

test('rejects invalid filters, bounds search and avoids conflicting delivery filters', () => {
    const query = emailListQuery({
        page: '-1',
        view: 'other',
        status: 'unknown',
        q: '\0  ',
    });
    assert.equal(
        listHref(KnownPages.CommunicationEmails, query),
        KnownPages.CommunicationEmails,
    );
    const issues = emailListQuery({
        view: 'issues',
        status: 'sent',
        q: 'p'.repeat(500),
    });
    assert.equal(issues.status, '');
    assert.equal(issues.q.length, 120);
});
