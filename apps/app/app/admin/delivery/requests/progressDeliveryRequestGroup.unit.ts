import assert from 'node:assert/strict';
import test from 'node:test';
import { getNextDeliveryRequestStatus } from './DeliveryRequestStatusFlow.ts';
import {
    progressDeliveryRequestGroup,
    type ReviewedRequest,
} from './progressDeliveryRequestGroup.ts';

function fixture(requests: ReviewedRequest[]) {
    const current = new Map(
        requests.map((request) => [request.id, { ...request }]),
    );
    const notifications: string[][] = [];
    const applied: string[] = [];
    const dependencies = {
        getRequest: async (id: string) => {
            const row = current.get(id);
            if (!row) return;
            return {
                state: row.state,
                slot: row.slotId ? { id: row.slotId } : null,
            };
        },
        advance: async ({ id, state, slotId }: ReviewedRequest) => {
            const next = getNextDeliveryRequestStatus(state);
            const row = current.get(id);
            if (!row || row.state !== state || row.slotId !== slotId || !next)
                return false;
            row.state = next;
            applied.push(id);
            return true;
        },
        notifyGroup: async (ids: string[]) => {
            notifications.push(ids);
        },
    };
    return { current, notifications, applied, dependencies };
}

const requests = [
    { id: 'one', state: 'ready', slotId: 1 },
    { id: 'two', state: 'pending', slotId: 1 },
    { id: 'three', state: 'confirmed', slotId: 1 },
    { id: 'four', state: 'fulfilled', slotId: 1 },
    { id: 'five', state: 'cancelled', slotId: 1 },
];

test('continues past a failure, reports skipped requests and never advances a success twice', async () => {
    const { dependencies, notifications, applied } = fixture(requests);
    const partial = await progressDeliveryRequestGroup({
        requests: [...requests, ...requests],
        mode: 'apply',
        dependencies: {
            ...dependencies,
            advance: async (row) => {
                if (row.id === 'two') throw new Error('transaction failed');
                return dependencies.advance(row);
            },
        },
    });
    assert.deepEqual(
        partial.outcomes.map((row) => [row.result, row.currentState]),
        [
            ['applied', 'fulfilled'],
            ['failed', 'pending'],
            ['applied', 'preparing'],
            ['ineligible', 'fulfilled'],
            ['ineligible', 'cancelled'],
        ],
    );
    assert.deepEqual(notifications, [['one', 'three']]);
    // Even replaying the entire old snapshot can only progress the failed entry.
    const retry = await progressDeliveryRequestGroup({
        requests,
        mode: 'apply',
        dependencies,
    });
    assert.deepEqual(
        retry.outcomes.map((row) => row.result),
        ['reconciled', 'applied', 'reconciled', 'ineligible', 'ineligible'],
    );
    assert.deepEqual(applied, ['one', 'three', 'two']);
    assert.deepEqual(notifications, [['one', 'three'], ['two']]);
});

test('rejects stale statuses, changed slots and missing requests without notifying', async () => {
    const { dependencies, current, notifications, applied } = fixture(requests);
    current.delete('one');
    current.set('two', { id: 'two', state: 'ready', slotId: 1 });
    current.set('three', { id: 'three', state: 'confirmed', slotId: 2 });
    const result = await progressDeliveryRequestGroup({
        requests,
        mode: 'apply',
        dependencies,
    });
    assert.deepEqual(
        result.outcomes.map((row) => row.result),
        ['missing', 'changed', 'moved', 'ineligible', 'ineligible'],
    );
    assert.deepEqual(applied, []);
    assert.deepEqual(notifications, []);
});

test('lost responses require a read-only reconciliation before retry', async () => {
    const { dependencies, applied, notifications } = fixture(requests);
    const subset = requests.slice(0, 2);
    const result = await progressDeliveryRequestGroup({
        requests: subset,
        mode: 'apply',
        dependencies: {
            ...dependencies,
            advance: async (row) => {
                if (row.id === 'one') await dependencies.advance(row);
                throw new Error('lost response');
            },
            getRequest: async () => {
                throw new Error('offline');
            },
        },
    });
    assert.deepEqual(
        result.outcomes.map((row) => row.result),
        ['unknown', 'unknown'],
    );
    const check = await progressDeliveryRequestGroup({
        requests: subset,
        mode: 'reconcile',
        dependencies,
    });
    assert.deepEqual(
        check.outcomes.map((row) => row.result),
        ['reconciled', 'failed'],
    );
    assert.deepEqual(applied, ['one']);
    assert.deepEqual(notifications, []);
});

test('a failed team notification cannot make a committed request retryable', async () => {
    const { dependencies } = fixture(requests);
    const result = await progressDeliveryRequestGroup({
        requests: requests.slice(0, 1),
        mode: 'apply',
        dependencies: {
            ...dependencies,
            notifyGroup: async () => {
                throw new Error('offline');
            },
        },
    });
    assert.equal(result.notificationFailed, true);
    assert.deepEqual(result.outcomes, [
        { id: 'one', result: 'applied', currentState: 'fulfilled' },
    ]);
});
