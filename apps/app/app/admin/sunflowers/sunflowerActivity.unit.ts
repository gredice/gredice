import assert from 'node:assert/strict';
import test from 'node:test';
import { knownEventTypes } from '@gredice/storage';
import { sunflowerActivity } from './sunflowerActivity.ts';

const base = {
    createdAt: new Date('2026-03-29T04:30:00Z'),
    aggregateId: 'account-7',
    account: {
        id: 'account-7',
        accountUsers: [
            {
                user: {
                    id: 'member-7',
                    displayName: 'Đurđa Šimić',
                    userName: 'member@example.test',
                },
            },
        ],
    },
};
const rows = [
    {
        ...base,
        id: 1,
        type: knownEventTypes.accounts.spendSunflowers,
        data: { amount: '12', reason: 'Narudžba' },
    },
    {
        ...base,
        id: 2,
        type: knownEventTypes.accounts.earnSunflowers,
        data: { amount: 5, reason: 'Dnevna nagrada' },
    },
    {
        ...base,
        id: 3,
        type: knownEventTypes.accounts.earnSunflowers,
        data: { amount: 10 },
    },
];

test('sunflower totals reflect signed values, member search and reason from the same events', () => {
    const all = sunflowerActivity(rows, {
        q: 'durda simic',
        amount: '',
        reason: '',
    });
    assert.equal(all.totalEarned, 15);
    assert.equal(all.totalSpent, 12);
    const spent = sunflowerActivity(rows, {
        q: 'member@example.test',
        amount: 'between:-12:0',
        reason: 'contains:narudz',
    });
    assert.deepEqual(
        spent.parsedEvents.map((event) => event.id),
        [1],
    );
    assert.equal(spent.totalEarned, 0);
    assert.equal(spent.totalSpent, 12);
    const empty = sunflowerActivity(rows, {
        q: 'account-7',
        amount: 'gte:10',
        reason: 'empty',
    });
    assert.deepEqual(
        empty.parsedEvents.map((event) => event.id),
        [3],
    );
    assert.equal(empty.totalEarned, 10);
    assert.equal(empty.totalSpent, 0);
});
