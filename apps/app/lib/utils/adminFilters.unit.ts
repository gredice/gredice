import assert from 'node:assert/strict';
import test from 'node:test';
import {
    isValidFilterValue,
    matchesGroup,
    parseGroup,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter/model';
import {
    applyView,
    filterQuery,
    normalizeLegacyDate,
    readFilters,
    viewValues,
} from '../../components/shared/filters/filterQuery.ts';
import { recordSearch } from './recordSearch.ts';
import { getTimeFilterRange, inTimeFilterRange } from './timeFilters.ts';

test('calendar periods use both Zagreb boundaries including 23 and 25 hour days', () => {
    for (const [period, now, first, last] of [
        [
            'yesterday',
            '2026-03-29T22:15:00Z',
            '2026-03-28T23:00:00Z',
            '2026-03-29T21:59:59.999Z',
        ],
        [
            '2026-10-25..2026-10-25',
            '2026-12-01T10:00:00Z',
            '2026-10-24T22:00:00Z',
            '2026-10-25T22:59:59.999Z',
        ],
        [
            'last-7-days',
            '2026-01-02T18:00:00Z',
            '2025-12-26T23:00:00Z',
            '2026-01-02T22:59:59.999Z',
        ],
        [
            'last-month',
            '2024-03-02T20:00:00Z',
            '2024-01-31T23:00:00Z',
            '2024-02-29T22:59:59.999Z',
        ],
        [
            'last-year',
            '2026-01-01T12:00:00Z',
            '2024-12-31T23:00:00Z',
            '2025-12-31T22:59:59.999Z',
        ],
    ]) {
        const range = getTimeFilterRange(period, new Date(now));
        assert.deepEqual(range, {
            fromDate: new Date(first),
            toDate: new Date(last),
        });
        assert.ok(inTimeFilterRange(new Date(first), range));
        assert.ok(inTimeFilterRange(new Date(last), range));
        assert.ok(!inTimeFilterRange(new Date(Date.parse(first) - 1), range));
        assert.ok(!inTimeFilterRange(new Date(Date.parse(last) + 1), range));
    }
    assert.deepEqual(getTimeFilterRange('all'), {});
    assert.deepEqual(getTimeFilterRange('2024-02-30..2024-03-01'), {});
});

test('removing all filters differs from resetting defaults and preserves search terms', () => {
    const filters = ['from', 'status'].map((key) => ({
        key,
        label: key,
        options: [{ value: 'all', label: 'Sve' }],
    }));
    const defaults = { from: 'last-30-days', status: 'active' };
    const all = filterQuery(
        'from=today&status=active&q=A1&page=3&cursor=123&tag=a&tag=b',
        filters,
        { from: '', status: '' },
    );
    assert.deepEqual(
        readFilters(filters, defaults, new URLSearchParams(all.toString())),
        { from: 'all', status: 'all' },
    );
    const reset = filterQuery(all.toString(), filters, 'reset');
    assert.equal(reset.toString(), 'q=A1&tag=a&tag=b');
    assert.deepEqual(readFilters(filters, defaults, reset), defaults);
});

test('account lookup matches an additional member, account ID, username and role-independent user ID', () => {
    const member = {
        id: 'xyz',
        role: 'farmer',
        userName: 'vrtlarka',
        displayName: 'Đurđa Šimić',
    };
    const account = {
        id: 'A1',
        accountUsers: [
            {
                user: {
                    id: 'another',
                    role: 'user',
                    userName: 'ana',
                    displayName: null,
                },
            },
            { user: member },
        ],
    };
    for (const query of ['a1', '#A1', 'xyz', 'VRTLARKA', 'Durda Simic'])
        assert.ok(recordSearch(query).matchesAccount(account));
    assert.ok(recordSearch('A1', 'farmer').matchesAccount(account));
    assert.ok(recordSearch('Durda', 'farmer').matchesAccount(account));
    assert.ok(!recordSearch('ana', 'farmer').matchesAccount(account));
    assert.ok(!recordSearch('', 'admin').matchesAccount(account));
    assert.ok(recordSearch('šimić').matchesUser(member));
    assert.ok(!recordSearch('Ana').matchesUser(member));
    assert.ok(
        recordSearch('a1').matchesAccount({ id: 'A1', accountUsers: [] }),
    );
});

test('view links normalize defaults, drop unrelated values, and restore only owned state', () => {
    const fields = [TIME_FILTER_OPTIONS];
    const params = new URLSearchParams(
        'q=Ana&sort=date&direction=asc&page=3&cursor=older&tab=1&tab=2',
    );
    const values = viewValues(params, fields, { from: 'last-14-days' }, false);
    assert.deepEqual(values, {
        from: 'last-14-days',
        sort: 'date',
        direction: 'asc',
    });
    const restored = applyView(params, fields, { name: 'Dva tjedna', values });
    assert.equal(
        restored?.toString(),
        'tab=1&tab=2&from=last-14-days&sort=date&direction=asc',
    );
    assert.equal(
        applyView(params, fields, {
            name: 'Staro',
            values: { unrecognized: 'true' },
        }),
        null,
    );
    const legacy = normalizeLegacyDate(
        new URLSearchParams('date=slot&from=today&q=A'),
    );
    assert.equal(legacy.get('legacySlot'), 'today');
    assert.equal(legacy.get('from'), 'all');
    assert.equal(legacy.get('q'), 'A');
});

test('relative appointments include today and six more Zagreb days spanning DST', () => {
    const now = new Date('2026-03-28T15:00:00Z');
    assert.deepEqual(getTimeFilterRange('tomorrow', now), {
        fromDate: new Date('2026-03-28T23:00:00Z'),
        toDate: new Date('2026-03-29T21:59:59.999Z'),
    });
    assert.deepEqual(getTimeFilterRange('next-7-days', now), {
        fromDate: new Date('2026-03-27T23:00:00Z'),
        toDate: new Date('2026-04-03T21:59:59.999Z'),
    });
    for (const period of [
        '2026-02-29..2026-03-01',
        '2026-10-30..2026-10-29',
        '2026-10-30..9999-12-31',
    ])
        assert.equal(isValidFilterValue(TIME_FILTER_OPTIONS, period), false);
});

test('advanced rules reject unknown, malformed, too deep or overlong expressions without dropping branches', () => {
    const fields = [TIME_FILTER_OPTIONS];
    const rule = { key: 'from', value: 'today' };
    const group = { join: 'and', rules: [rule] };
    const nested = { join: 'or', rules: [group, rule] };
    const parsed = parseGroup(JSON.stringify(nested), fields);
    assert.ok(parsed);
    assert.ok(
        matchesGroup(
            parsed,
            (key, value) => key === 'from' && value === 'today',
        ),
    );
    for (const invalid of [
        { ...group, rules: [] },
        { join: 'not', rules: [rule] },
        { ...group, rules: [rule, { key: 'gone', value: '42' }] },
        { ...group, rules: Array(13).fill(rule) },
        { ...group, rules: [{ ...group, rules: [nested] }] },
        { ...group, rules: [{ ...rule, value: 'all' }] },
    ])
        assert.equal(parseGroup(JSON.stringify(invalid), fields), null);
});

test('multi-role and excluded roles are checked against the member matching the search', () => {
    const account = {
        id: 'a',
        accountUsers: ['admin', 'farmer'].map((role, index) => ({
            user: {
                id: String(index),
                userName: ['Ana', 'Ivo'][index],
                role,
                displayName: null,
            },
        })),
    };
    assert.ok(recordSearch('Ivo', 'driver,farmer').matchesAccount(account));
    assert.ok(!recordSearch('Ana', 'driver,farmer').matchesAccount(account));
    assert.ok(!recordSearch('Ivo', '!farmer').matchesAccount(account));
});
