import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const storage = await import('@gredice/storage');

type CreatedOperation = { timestamp?: Date };
type ScheduledEvent = { data?: { scheduledDate?: string } };

const created: CreatedOperation[] = [];
const scheduledDates: (string | undefined)[] = [];
const task = {
    id: 12,
    entityId: 7,
    status: 'planned',
    taskVersionEventId: 40,
    accountId: 'account-test',
};

mock.module('@gredice/storage', {
    namedExports: {
        ...storage,
        createEvent: async (event: ScheduledEvent) => {
            scheduledDates.push(event.data?.scheduledDate);
        },
        createOperation: async (operation: CreatedOperation) => {
            created.push(operation);
            return task.id;
        },
        getOperationById: async () => task,
        getRaisedBed: async () => ({ id: 50, status: 'approved' }),
        unacceptOperation: async () => {},
        withOperationScheduleTaskTransaction: async (
            _operationId: number,
            run: (transaction: unknown) => Promise<unknown>,
        ) => run({}),
    },
});
mock.module('@gredice/notifications', {
    namedExports: {
        notifyDetailedRaisedBedInspectionVerified: async () => {},
        notifyOperationAssignedUsers: async () => {},
        notifyOperationUpdate: async () => {},
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: { auth: async () => ({ userId: 'admin-test' }) },
});

const {
    bulkCreateOperationsAction,
    createOperationAction,
    rescheduleOperationAction,
} = await import('./operationActions.ts');

function form(values: Record<string, string>) {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) {
        data.set(name, value);
    }
    return data;
}

const newTask = {
    entityId: '7',
    entityTypeName: 'operation',
    accountId: 'account-test',
    raisedBedId: '50',
};

test.beforeEach(() => {
    created.length = 0;
    scheduledDates.length = 0;
});

test('a new task keeps the exact moments that the admin typed', async () => {
    const result = await createOperationAction(
        form({
            ...newTask,
            scheduledDate: '2026-12-28T07:00:00.000Z',
            timestamp: '2026-12-26T21:30:00.000Z',
        }),
    );

    assert.equal(result.success, true);
    assert.equal(
        created[0]?.timestamp?.toISOString(),
        '2026-12-26T21:30:00.000Z',
    );
    assert.deepEqual(scheduledDates, ['2026-12-28T07:00:00.000Z']);
});

test('a task typed for 00:00 is planned for that day, not for the day before', async () => {
    // 28 December at 00:00 on the Zagreb clock.
    const midnight = '2026-12-27T23:00:00.000Z';
    await createOperationAction(
        form({ ...newTask, scheduledDate: midnight, timestamp: midnight }),
    );
    await bulkCreateOperationsAction(
        null,
        form({ entityId: '7', scheduledDate: midnight, targets: 'farm|3' }),
    );

    assert.deepEqual(scheduledDates, [
        '2026-12-28T00:00:00.000Z',
        '2026-12-28T00:00:00.000Z',
    ]);
    // When the task was created stays the exact moment.
    assert.equal(created[0]?.timestamp?.toISOString(), midnight);
});

test('a new task without times is created now and stays unplanned', async () => {
    const result = await createOperationAction(
        form({ ...newTask, scheduledDate: '', timestamp: '' }),
    );

    assert.equal(result.success, true);
    assert.equal(created.length, 1);
    assert.equal(created[0]?.timestamp, undefined);
    assert.deepEqual(scheduledDates, []);
});

for (const field of ['scheduledDate', 'timestamp']) {
    test(`a new task is refused when ${field} has no time zone`, async () => {
        const result = await createOperationAction(
            form({ ...newTask, [field]: '2026-12-28T08:00' }),
        );

        assert.equal(result.success, false);
        assert.match(result.message ?? '', /vrijeme nije ispravno/);
        assert.deepEqual(created, []);
        assert.deepEqual(scheduledDates, []);
    });
}

test('several tasks are planned for the exact moment', async () => {
    const result = await bulkCreateOperationsAction(
        null,
        form({
            entityId: '7',
            scheduledDate: '2026-12-28T07:00:00.000Z',
            targets: 'farm|3',
        }),
    );

    assert.equal(result.success, true, result.message);
    assert.equal(created.length, 1);
    assert.deepEqual(scheduledDates, ['2026-12-28T07:00:00.000Z']);
});

test('several tasks are refused when the time has no zone', async () => {
    const result = await bulkCreateOperationsAction(
        null,
        form({
            entityId: '7',
            scheduledDate: '2026-12-28T08:00',
            targets: 'farm|3',
        }),
    );

    assert.equal(result.success, false);
    assert.match(result.message, /Planirani datum: vrijeme nije ispravno/);
    assert.deepEqual(created, []);
});

test('moving a task still takes a plain day', async () => {
    const result = await rescheduleOperationAction(
        form({
            operationId: '12',
            expectedEntityId: '7',
            expectedTaskVersionEventId: '40',
            scheduledDate: '2026-12-28',
        }),
    );

    assert.equal(result.success, true);
    assert.deepEqual(scheduledDates, ['2026-12-28T00:00:00.000Z']);
});
