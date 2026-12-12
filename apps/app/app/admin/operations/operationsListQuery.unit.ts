import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createOperationsListQueryKey,
    createOperationsListSearchParams,
    filterOperationsByEntityIds,
    normalizeOperationsListRecordType,
    operationConditions,
    operationsListFilters,
    parseOperationsListOperationEntityIds,
    serializeOperationsListOperationEntityIds,
} from './operationsListQuery';
import type { OperationsListSort } from './operationsListTypes';

test('normalizeOperationsListRecordType accepts supported record types', () => {
    assert.equal(normalizeOperationsListRecordType('operation'), 'operation');
    assert.equal(normalizeOperationsListRecordType('sowing'), 'sowing');
    assert.equal(normalizeOperationsListRecordType('unknown'), 'all');
    assert.equal(normalizeOperationsListRecordType(undefined), 'all');
});

test('parseOperationsListOperationEntityIds keeps valid unique positive IDs', () => {
    assert.deepEqual(parseOperationsListOperationEntityIds(undefined), []);
    assert.deepEqual(parseOperationsListOperationEntityIds(''), []);
    assert.deepEqual(
        parseOperationsListOperationEntityIds(' 42,7,42,0,-1,abc,8.5,11 '),
        [42, 7, 11],
    );
});

test('serializeOperationsListOperationEntityIds uses the URL filter format', () => {
    assert.equal(serializeOperationsListOperationEntityIds([]), '');
    assert.equal(
        serializeOperationsListOperationEntityIds([42, 7, 42, 0]),
        '42,7',
    );
});

test('filterOperationsByEntityIds filters matching operations and ignores unknown IDs safely', () => {
    const operations = [
        { id: 1, entityId: 42 },
        { id: 2, entityId: 7 },
        { id: 3, entityId: 11 },
    ];

    assert.deepEqual(filterOperationsByEntityIds(operations, []), operations);
    assert.deepEqual(filterOperationsByEntityIds(operations, [7, 999]), [
        { id: 2, entityId: 7 },
    ]);
});

test('operations list search params and query key include record type and operation filters', () => {
    const sort: OperationsListSort = {
        key: 'date',
        direction: 'desc',
    };
    const params = createOperationsListSearchParams({
        direction: sort.direction,
        fromFilter: 'last-14-days',
        limit: 40,
        cursor: 'next-page',
        operationEntityIds: [42, 7],
        recordType: 'sowing',
        sortKey: sort.key,
    });

    assert.equal(params.get('operations'), '42,7');
    assert.equal(params.get('type'), 'sowing');
    assert.equal(params.get('from'), 'last-14-days');
    assert.equal(params.get('cursor'), 'next-page');
    assert.deepEqual(
        createOperationsListQueryKey({
            fromFilter: 'last-14-days',
            operationEntityIds: [42, 7],
            recordType: 'sowing',
            sort,
        }),
        ['admin-operations', 'last-14-days', 'sowing', '42,7', 'date', 'desc'],
    );
});

test('operation and sowing links keep list filters separate from the schedule and cursor', () => {
    assert.deepEqual(
        operationsListFilters({
            from: 'all',
            type: 'sowing',
            operations: '42,7,42,abc',
            scheduleDate: '2026-01-01',
            cursor: 'older',
        }),
        { from: 'all', type: 'sowing', operations: '42,7' },
    );
    assert.deepEqual(operationsListFilters({ type: 'unknown' }), {
        from: '',
        type: '',
        operations: '',
    });
});

test('filter state survives paging and navigating back from operation details', () => {
    const conditions = {
        excluded: true,
        status: 'planned,new',
        q: 'Ana',
        rules: 'group',
    };
    const params = createOperationsListSearchParams({
        conditions,
        operationEntityIds: [42, 7],
        fromFilter: 'all',
        recordType: 'operation',
        limit: 1,
        sortKey: 'status',
        direction: 'asc',
    });
    assert.equal(params.get('operations'), '!42,7');
    assert.deepEqual(operationsListFilters(Object.fromEntries(params)), {
        type: 'operation',
        operations: '!42,7',
        q: 'Ana',
        rules: 'group',
        sort: 'status',
        direction: 'asc',
        status: 'planned,new',
        from: 'all',
    });
});

test('malformed dates or operation IDs cannot produce unfiltered pages', () => {
    for (const params of [
        { operations: '!7,' },
        { operations: 'abc' },
        { type: 'old' },
        { from: 'bad-time' },
        { operations: ['2', '3'] },
    ])
        assert.ok(operationConditions(params).invalid);
    assert.ok(
        !operationConditions({ operations: '!7,42', from: 'all' }).invalid,
    );
});
