import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildOperationsListPage,
    findSowingTaskDetails,
    type OperationsListContext,
} from './operationsListData.ts';

const createdAt = new Date('2026-07-01T08:00:00.000Z');

function buildContext(): OperationsListContext {
    return {
        accounts: [
            {
                id: 'account-1',
                accountUsers: [{ user: { userName: 'garden-owner' } }],
            },
        ],
        farms: [{ id: 1, name: 'Farma Zagreb' }],
        gardens: [{ id: 10, farmId: 1, name: 'Vrt Zagreb' }],
        operationFilterOptions: [],
        operationDefinitions: [
            { id: 501, information: { label: 'Zalijevanje' } },
            { id: 502, information: { label: 'Plijevljenje' } },
        ],
        plantSorts: [
            {
                id: 701,
                information: { name: 'Rajčica' },
                image: {
                    cover: {
                        url: 'https://cdn.example.com/plants/tomato.webp',
                    },
                },
            },
            {
                id: 702,
                information: {
                    name: 'Paprika',
                    plant: {
                        id: 801,
                        image: {
                            cover: {
                                url: 'https://cdn.example.com/plants/pepper.webp',
                            },
                        },
                    },
                },
            },
            { id: 703, information: { name: 'Salata' } },
        ],
        users: [
            {
                id: 'farmer-1',
                userName: 'farmer.one',
                displayName: 'Farmer One',
            },
        ],
        raisedBeds: [
            {
                id: 100,
                accountId: 'account-1',
                gardenId: 10,
                physicalId: 'A1',
                name: 'Gredica A1',
                fields: [
                    {
                        id: 1001,
                        positionIndex: 0,
                        plantCycles: [
                            {
                                plantPlaceEventId: 9001,
                                positionIndex: 0,
                                active: true,
                                plantStatus: 'sowed',
                                plantSortId: 701,
                                plantScheduledDate: new Date(
                                    '2026-07-02T06:00:00.000Z',
                                ),
                                sowingLocation: 'direct',
                                plantSowDate: new Date(
                                    '2026-07-04T06:30:00.000Z',
                                ),
                                startedAt: createdAt,
                                endedAt: new Date('2026-07-04T06:30:00.000Z'),
                                eventIds: [9001, 9004],
                                endedEventId: 9004,
                                assignedUserIds: ['farmer-1'],
                                assignedBy: 'admin-1',
                                assignedAt: new Date(
                                    '2026-07-01T09:00:00.000Z',
                                ),
                            },
                        ],
                    },
                    {
                        id: 1002,
                        positionIndex: 1,
                        plantCycles: [
                            {
                                plantPlaceEventId: 9002,
                                positionIndex: 1,
                                active: true,
                                plantStatus: 'planned',
                                plantSortId: 702,
                                plantScheduledDate: new Date(
                                    '2026-07-02T07:00:00.000Z',
                                ),
                                sowingLocation: 'greenhouse',
                                startedAt: createdAt,
                                endedAt: createdAt,
                            },
                        ],
                    },
                    {
                        id: 1003,
                        positionIndex: 2,
                        plantCycles: [
                            {
                                plantPlaceEventId: 9003,
                                positionIndex: 2,
                                active: false,
                                plantStatus: 'deleted',
                                plantSortId: 703,
                                plantScheduledDate: new Date(
                                    '2026-06-10T07:00:00.000Z',
                                ),
                                sowingLocation: 'direct',
                                stoppedDate: new Date(
                                    '2026-06-11T07:00:00.000Z',
                                ),
                                eventIds: [9003, 9005],
                                endedEventId: 9005,
                                cancellationReason: 'Promjena plana',
                                startedAt: new Date('2026-06-09T07:00:00.000Z'),
                                endedAt: new Date('2026-06-11T07:00:00.000Z'),
                            },
                        ],
                    },
                ],
            },
        ],
    };
}

test('operations list merges operation and sowing rows before sorting, filtering, and paging', () => {
    const page = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        limit: 2,
        operations: [
            {
                id: 301,
                entityId: 501,
                entityTypeName: 'operation',
                taskVersionEventId: 9101,
                status: 'planned',
                accountId: 'account-1',
                farmId: 1,
                gardenId: 10,
                raisedBedId: 100,
                timestamp: new Date('2026-07-03T07:00:00.000Z'),
                createdAt,
                scheduledDate: new Date('2026-07-03T07:00:00.000Z'),
                completedAt: null,
                assignedUsers: [
                    {
                        userName: 'farmer.one',
                        displayName: 'Farmer One',
                    },
                ],
            },
        ],
        sort: { key: 'date', direction: 'desc' },
    });

    assert.equal(page.totalCount, 3);
    assert.ok(page.nextCursor);
    assert.deepEqual(
        page.items.map((operation) => operation.rowId),
        ['sowing:1001:9001', 'operation:301'],
    );
    const operation = page.items[1];
    assert.ok(operation);
    assert.equal(operation.kind, 'operation');
    if (operation.kind === 'operation') {
        assert.equal(operation.taskVersionEventId, 9101);
    }

    const sowing = page.items[0];
    assert.ok(sowing);
    assert.equal(sowing.kind, 'sowing');
    if (sowing.kind !== 'sowing') {
        throw new Error('Expected first row to be a sowing task');
    }

    assert.equal(sowing.label, 'Sijanje: Rajčica');
    assert.equal(sowing.status, 'completed');
    assert.equal(sowing.entityTypeName, 'sowing');
    assert.equal(sowing.raisedBedFieldId, 1001);
    assert.equal(sowing.sowingLocation, 'direct');
    assert.deepEqual(sowing.assignedUserNames, ['Farmer One']);
    assert.equal(
        sowing.operationDefinition.image?.cover?.url,
        'https://cdn.example.com/plants/tomato.webp',
    );

    const nextPage = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        limit: 2,
        cursor: page.nextCursor,
        operations: [
            {
                id: 301,
                entityId: 501,
                entityTypeName: 'operation',
                taskVersionEventId: 9101,
                status: 'planned',
                accountId: 'account-1',
                farmId: 1,
                gardenId: 10,
                raisedBedId: 100,
                timestamp: new Date('2026-07-03T07:00:00.000Z'),
                createdAt,
                scheduledDate: new Date('2026-07-03T07:00:00.000Z'),
                completedAt: null,
            },
        ],
        sort: { key: 'date', direction: 'desc' },
    });

    assert.equal(nextPage.nextCursor, null);
    assert.deepEqual(
        nextPage.items.map((operation) => operation.rowId),
        ['sowing:1002:9002'],
    );
    assert.equal(nextPage.items[0]?.label, 'Sijanje u stakleniku: Paprika');
    assert.equal(
        nextPage.items[0]?.operationDefinition.image?.cover?.url,
        'https://cdn.example.com/plants/pepper.webp',
    );
});

test('operations list rows say whether the task has a customer', () => {
    const task = {
        entityId: 501,
        entityTypeName: 'operation',
        taskVersionEventId: 9101,
        status: 'pendingVerification' as const,
        timestamp: new Date('2026-07-03T07:00:00.000Z'),
    };
    const page = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        operationEntityIds: [501],
        operations: [
            { ...task, id: 301, accountId: 'account-1' },
            { ...task, id: 302, farmId: 1 },
        ],
        sort: { key: 'date', direction: 'asc' },
    });

    assert.deepEqual(
        page.items.map((row) => [
            row.id,
            row.kind === 'operation' && row.accountId,
        ]),
        [
            [302, null],
            [301, 'account-1'],
        ],
    );
});

test('operations list entity filter narrows operations and hides sowing rows', () => {
    const page = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        operationEntityIds: [502],
        operations: [
            {
                id: 301,
                entityId: 501,
                entityTypeName: 'operation',
                taskVersionEventId: 9101,
                status: 'planned',
                timestamp: new Date('2026-07-03T07:00:00.000Z'),
            },
            {
                id: 302,
                entityId: 502,
                entityTypeName: 'operation',
                taskVersionEventId: 9102,
                status: 'planned',
                timestamp: new Date('2026-07-04T07:00:00.000Z'),
            },
        ],
        sort: { key: 'date', direction: 'desc' },
    });

    assert.equal(page.totalCount, 1);
    assert.deepEqual(
        page.items.map((operation) => operation.rowId),
        ['operation:302'],
    );
});

test('operations list keeps customer requests separate from farmer completion notes', () => {
    const page = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        operations: [
            {
                id: 303,
                entityId: 501,
                entityTypeName: 'operation',
                taskVersionEventId: 9103,
                status: 'completed',
                timestamp: new Date('2026-07-03T07:00:00.000Z'),
                completedAt: new Date('2026-07-03T07:15:00.000Z'),
                requestNote: '  Molim sačuvajte listove.  ',
                completionNotes:
                    '  Zaliveno nakon berbe.\nTlo je još uvijek vlažno.  ',
            },
        ],
    });

    const operation = page.items.find(
        (candidate) => candidate.rowId === 'operation:303',
    );

    assert.ok(operation);
    assert.equal(operation.kind, 'operation');
    if (operation.kind === 'operation') {
        assert.equal(operation.requestNote, 'Molim sačuvajte listove.');
        assert.equal(
            operation.completionNotes,
            'Zaliveno nakon berbe.\nTlo je još uvijek vlažno.',
        );
    }
});

test('operations list record type filter selects operation or sowing rows', () => {
    const operations = [
        {
            id: 301,
            entityId: 501,
            entityTypeName: 'operation',
            taskVersionEventId: 9101,
            status: 'planned',
            timestamp: new Date('2026-07-03T07:00:00.000Z'),
        },
        {
            id: 302,
            entityId: 502,
            entityTypeName: 'operation',
            taskVersionEventId: 9102,
            status: 'planned',
            timestamp: new Date('2026-07-04T07:00:00.000Z'),
        },
    ] satisfies Parameters<typeof buildOperationsListPage>[0]['operations'];
    const operationPage = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        operations,
        recordType: 'operation',
    });
    const sowingPage = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        operations,
        recordType: 'sowing',
    });

    assert.deepEqual(
        operationPage.items.map((operation) => operation.kind),
        ['operation', 'operation'],
    );
    assert.deepEqual(
        sowingPage.items.map((operation) => operation.kind),
        ['sowing', 'sowing'],
    );
});

test('sowing task details expose cycle, assignment, location, and event metadata', () => {
    const details = findSowingTaskDetails({
        context: buildContext(),
        plantCycleEventId: 9001,
        raisedBedFieldId: 1001,
    });

    assert.ok(details);
    assert.equal(details.plantSortName, 'Rajčica');
    assert.equal(details.accountId, 'account-1');
    assert.equal(details.farmId, 1);
    assert.equal(details.gardenId, 10);
    assert.equal(details.raisedBedId, 100);
    assert.deepEqual(details.assignedUsers, [
        { id: 'farmer-1', label: 'Farmer One' },
    ]);
    assert.equal(details.assignedBy, 'admin-1');
    assert.equal(details.assignedAt, '2026-07-01T09:00:00.000Z');
    assert.deepEqual(details.eventIds, [9001, 9004]);
    assert.equal(details.endedEventId, 9004);
    assert.equal(
        findSowingTaskDetails({
            context: buildContext(),
            plantCycleEventId: 9999,
            raisedBedFieldId: 1001,
        }),
        null,
    );
});

test('operations list can surface canceled sowing cycles when their relevant date is in range', () => {
    const page = buildOperationsListPage({
        context: buildContext(),
        fromDate: new Date('2026-06-01T00:00:00.000Z'),
        operations: [],
        sort: { key: 'date', direction: 'asc' },
    });

    const canceledSowing = page.items.find(
        (operation) => operation.rowId === 'sowing:1003:9003',
    );

    assert.ok(canceledSowing);
    assert.equal(canceledSowing.kind, 'sowing');
    assert.equal(canceledSowing.status, 'canceled');
    assert.equal(canceledSowing.timestamp, '2026-06-11T07:00:00.000Z');
});

test('operations list keeps blocked operation and sowing timestamps distinct from completion', () => {
    const context = buildContext();
    const raisedBed = context.raisedBeds[0];
    assert.ok(raisedBed);
    raisedBed.fields.push({
        id: 1004,
        positionIndex: 3,
        plantCycles: [
            {
                active: true,
                blockedAt: new Date('2026-07-05T09:15:00.000Z'),
                blockedBy: 'farmer-1',
                blockImageUrls: ['https://example.com/blocker.jpg'],
                blockNote: 'Tlo je poplavljeno.',
                blockReasonCode: 'location_not_ready',
                blockReasonLabel: 'Biljka, gredica ili lokacija nije spremna',
                endedAt: new Date('2026-07-01T08:00:00.000Z'),
                endedEventId: 9010,
                eventIds: [9006, 9010],
                plantPlaceEventId: 9006,
                plantScheduledDate: new Date('2026-07-05T06:00:00.000Z'),
                plantSortId: 703,
                plantStatus: 'blocked',
                positionIndex: 3,
                sowingLocation: 'direct',
                startedAt: createdAt,
            },
        ],
    });

    const page = buildOperationsListPage({
        context,
        fromDate: new Date('2026-07-05T00:00:00.000Z'),
        operations: [
            {
                blockedAt: new Date('2026-07-05T10:30:00.000Z'),
                entityId: 501,
                entityTypeName: 'operation',
                id: 303,
                taskVersionEventId: 9103,
                status: 'blocked',
                timestamp: new Date('2026-06-05T06:30:00.000Z'),
            },
        ],
        sort: { key: 'date', direction: 'asc' },
    });

    assert.deepEqual(
        page.items.map(({ rowId, status, timestamp, completedAt }) => ({
            completedAt,
            rowId,
            status,
            timestamp,
        })),
        [
            {
                completedAt: null,
                rowId: 'sowing:1004:9006',
                status: 'blocked',
                timestamp: '2026-07-05T09:15:00.000Z',
            },
            {
                completedAt: null,
                rowId: 'operation:303',
                status: 'blocked',
                timestamp: '2026-07-05T10:30:00.000Z',
            },
        ],
    );

    const details = findSowingTaskDetails({
        context,
        plantCycleEventId: 9006,
        raisedBedFieldId: 1004,
    });
    assert.ok(details);
    assert.equal(details.blockedAt, '2026-07-05T09:15:00.000Z');
    assert.equal(details.blockedBy, 'farmer-1');
    assert.equal(details.blockReasonCode, 'location_not_ready');
    assert.equal(
        details.blockReasonLabel,
        'Biljka, gredica ili lokacija nije spremna',
    );
    assert.equal(details.blockNote, 'Tlo je poplavljeno.');
    assert.deepEqual(details.blockImageUrls, [
        'https://example.com/blocker.jpg',
    ]);
});

test('operation pagination applies the upper boundary to sowings and binds it to the cursor', () => {
    const options = {
        context: buildContext(),
        operations: [],
        fromDate: new Date('2026-07-02T00:00:00Z'),
        limit: 1,
    };
    const first = buildOperationsListPage({
        ...options,
        toDate: new Date('2026-07-04T22:00:00Z'),
    });
    const cursor = first.nextCursor;
    assert.ok(cursor);
    const shorter = { ...options, toDate: new Date('2026-07-03T22:00:00Z') };
    assert.equal(buildOperationsListPage(shorter).totalCount, 1);
    assert.throws(() => buildOperationsListPage({ ...shorter, cursor }));
});

test('operation groups, negative selection and text apply before totals, sorting and cursor boundaries', () => {
    const context = buildContext();
    context.operationFilterOptions = [
        { value: '501', label: 'Zalijevanje' },
        { value: '502', label: 'Plijevljenje' },
    ];
    const operations = [501, 501, 502].map((entityId, index) => ({
        id: index + 1,
        entityId,
        entityTypeName: 'operation',
        taskVersionEventId: index + 11,
        status: 'planned' as const,
        timestamp: new Date('2026-07-03T07:00:00Z'),
    }));
    const conditions = {
        excluded: true,
        status: '!completed,failed',
        q: 'zalijevanje',
        rules: JSON.stringify({
            join: 'or',
            rules: [
                { key: 'status', value: 'planned' },
                { key: 'operations', value: '502' },
            ],
        }),
    };
    const options = {
        context,
        operations,
        conditions,
        operationEntityIds: [502],
        limit: 1,
    };
    const first = buildOperationsListPage(options);
    assert.equal(first.totalCount, 2);
    assert.ok(first.nextCursor);
    const cursor = first.nextCursor;
    assert.equal(
        buildOperationsListPage({ ...options, cursor }).items.length,
        1,
    );
    assert.throws(() =>
        buildOperationsListPage({
            ...options,
            cursor,
            conditions: { ...conditions, q: 'other' },
        }),
    );
    assert.equal(
        buildOperationsListPage({
            ...options,
            conditions: { ...conditions, rules: 'broken' },
        }).totalCount,
        0,
    );
    assert.equal(
        buildOperationsListPage({ ...options, operationEntityIds: [999] })
            .totalCount,
        0,
    );
});
