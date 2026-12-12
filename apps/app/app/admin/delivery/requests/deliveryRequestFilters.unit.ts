import assert from 'node:assert/strict';
import test from 'node:test';
import { groupDeliveryRequests } from './DeliveryRequestGroups.ts';
import { filterDeliveryRequests } from './deliveryRequestFilters.ts';

// The day Zagreb switches to summer time spans 23:00 UTC to 22:00 UTC.
const now = new Date('2026-03-29T10:00:00Z');

function request(
    id: string,
    state: string,
    mode: 'pickup' | 'delivery' = 'delivery',
    startAt: string | null = '2026-03-28T23:00:00Z',
) {
    return {
        id,
        state,
        mode,
        accountId: 'account',
        operationId: 13,
        createdAt: now,
        slot: startAt ? { id: 8, startAt: new Date(startAt) } : null,
        address: { contactName: 'Đurđa', city: 'Čakovec' },
        location: { name: 'Tržnica', city: 'Zagreb' },
    };
}

test('multiple statuses filter before grouping, with hidden siblings excluded from review', () => {
    const rows = [
        request('a', 'preparing'),
        request('b', 'pending'),
        request('c', 'ready'),
        request('d', 'cancelled'),
    ];
    const { visible, hiddenByGroup } = filterDeliveryRequests(
        rows,
        {
            status: 'preparing,ready',
            mode: '!pickup',
            slot: 'today',
        },
        now,
    );
    const groups = groupDeliveryRequests(visible);
    assert.equal(groups.length, 1);
    assert.deepEqual(
        groups[0]?.requests.map(({ id }) => id),
        ['a', 'c'],
    );
    assert.equal(hiddenByGroup.get(groups[0].key), 2);
    assert.deepEqual(
        filterDeliveryRequests(rows, { status: '!preparing,ready' }, now)
            .visible,
        [rows[1], rows[3]],
    );
    assert.deepEqual(
        filterDeliveryRequests(rows, {}, now).visible,
        rows.slice(0, 3),
    );
    assert.deepEqual(
        filterDeliveryRequests(rows, { status: '!active' }, now).visible,
        [rows[3]],
    );
});

test('strict slots never substitute creation time, old links keep that fallback', () => {
    const rows = [
        request('none', 'ready', 'pickup', null),
        request('before', 'ready', 'pickup', '2026-03-28T22:59:59Z'),
        request('first', 'ready', 'pickup'),
        request('last', 'ready', 'pickup', '2026-03-29T21:59:59.999Z'),
        request('next', 'ready', 'pickup', '2026-03-29T22:00:00Z'),
    ];
    const list = (params: Record<string, string>) =>
        filterDeliveryRequests(rows, params, now);
    assert.deepEqual(list({ slot: 'today' }).visible, rows.slice(2, 4));
    assert.deepEqual(list({ slot: 'tomorrow' }).visible, [rows[4]]);
    assert.deepEqual(list({ slot: 'missing' }).visible, [rows[0]]);
    assert.deepEqual(list({ slot: 'present' }).visible, rows.slice(1));
    assert.deepEqual(list({ from: 'today' }).visible, rows);
    assert.deepEqual(list({ from: 'yesterday', slot: 'today' }).visible, []);
    const legacy = list({ date: 'slot', from: 'today' });
    assert.equal(legacy.legacy, true);
    assert.deepEqual(legacy.visible, [rows[0], rows[2], rows[3]]);
    assert.deepEqual(
        list({ legacySlot: 'today', from: 'all' }).visible,
        legacy.visible,
    );
});

test('nested OR matches ready deliveries today or pickups without a slot, constrained by chips and search', () => {
    const rows = [
        request('delivery', 'ready'),
        request('not-ready', 'preparing'),
        request('late', 'ready', 'delivery', '2026-03-30T12:00:00Z'),
        request('pickup', 'pending', 'pickup', null),
        request('booked', 'ready', 'pickup'),
        request('cancelled', 'cancelled', 'pickup', null),
    ];
    const rules = JSON.stringify({
        join: 'or',
        rules: [
            {
                join: 'and',
                rules: [
                    { key: 'mode', value: 'delivery' },
                    { key: 'slot', value: 'today' },
                    { key: 'status', value: 'ready' },
                ],
            },
            {
                join: 'and',
                rules: [
                    { key: 'mode', value: 'pickup' },
                    { key: 'slot', value: 'missing' },
                ],
            },
        ],
    });
    const list = (params = {}) =>
        filterDeliveryRequests(rows, { rules, ...params }, now).visible;
    assert.deepEqual(list(), [rows[0], rows[3]]);
    assert.deepEqual(list({ q: 'trznica' }), [rows[3]]);
    assert.deepEqual(list({ q: 'durda cak' }), [rows[0]]);
    assert.deepEqual(list({ city: 'eq:cakovec' }), [rows[0]]);
    assert.deepEqual(list({ city: 'contains:zag', q: '#13' }), [rows[3]]);
});

test('invalid, ambiguous or stale conditions cannot widen the set of action targets', () => {
    for (const params of [
        { rules: '{' },
        {
            rules: '{"join":"or","rules":[{"key":"status","value":"ready"},{"key":"unknown","value":"ready"}]}',
        },
        { status: 'active,ready' },
        { status: '!obsolete' },
        { status: ['ready', 'active'] },
        { mode: 'pickup,obsolete' },
        { slot: '2026-02-29..2026-03-30' },
        { from: '2026-04-01..2026-03-31' },
        { date: 'slot', legacySlot: 'today' },
    ]) {
        const results = filterDeliveryRequests(
            [request('a', 'ready')],
            params,
            now,
        );
        assert.equal(results.invalid, true);
        assert.deepEqual(results.visible, []);
    }
});

test('option counts ignore only their own field and retain search', () => {
    const rows = [
        request('a', 'preparing'),
        request('b', 'pending'),
        request('c', 'ready'),
        request('d', 'cancelled'),
        request('e', 'ready', 'pickup'),
        { ...request('f', 'ready'), operationId: 99 },
    ];
    const { visible, counts } = filterDeliveryRequests(
        rows,
        { mode: 'delivery', status: 'ready', q: '13' },
        now,
    );
    assert.deepEqual(visible, [rows[2]]);
    assert.equal(counts?.['status:active'], 3);
    assert.equal(counts?.['status:ready'], 1);
    assert.equal(counts?.['status:cancelled'], 1);
    assert.equal(counts?.['mode:delivery'], 1);
    assert.equal(counts?.['mode:pickup'], 1);
});
