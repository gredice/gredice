import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { BulkScheduleRequest } from '../admin/schedule/bulkScheduleActionModel';

const auth = mock.fn(async (_roles: string[]) => {});
const revalidatePath = mock.fn();
const getRaisedBedFieldContext = mock.fn(async (_id: number) => ({
    id: 8,
    positionIndex: 0,
}));
const acceptOperationAction = mock.fn(async (..._args: unknown[]) => ({
    success: false,
    message: 'Radnja se u međuvremenu promijenila.',
}));
const acceptRaisedBedFieldAction = mock.fn(async (..._args: unknown[]) => ({
    success: true,
    scheduleTaskVersions: [{ key: 'field:1', previous: 15, current: 16 }],
}));
const assignOperationUserAction = mock.fn(async (..._args: unknown[]) => ({
    success: true,
}));
const assignRaisedBedFieldUserAction = mock.fn(async (..._args: unknown[]) => ({
    success: true,
}));
const rescheduleOperationAction = mock.fn(async (_formData: FormData) => ({
    success: true,
}));
const rescheduleRaisedBedFieldAction = mock.fn(
    async (_formData: FormData, _id: number) => ({ success: true }),
);
const cancelOperationAction = mock.fn(async (_formData: FormData) => ({
    success: true,
}));
const cancelRaisedBedFieldAction = mock.fn(
    async (_formData: FormData, _id: number) => ({ success: true }),
);

class ScheduleTaskSubmissionError extends Error {}

mock.module('@gredice/storage', {
    exports: { getRaisedBedFieldContext, ScheduleTaskSubmissionError },
});
mock.module('next/cache', { namedExports: { revalidatePath } });
mock.module('../../lib/auth/auth.ts', { namedExports: { auth } });
mock.module('./operationActions.ts', {
    namedExports: {
        acceptOperationAction,
        assignOperationUserAction,
        rescheduleOperationAction,
        cancelOperationAction,
    },
});
mock.module('./raisedBedFieldsActions.ts', {
    namedExports: {
        acceptRaisedBedFieldAction,
        assignRaisedBedFieldUserAction,
        rescheduleRaisedBedFieldAction,
        cancelRaisedBedFieldAction,
    },
});

const { bulkScheduleAction } = await import('./bulkScheduleActions.ts');
const targets: BulkScheduleRequest['targets'] = [
    { kind: 'operation', id: 1, entityId: 5, taskVersionEventId: 10 },
    {
        kind: 'field',
        id: 1,
        expectedPlantCycleEventId: 13,
        expectedPlantCycleVersionEventId: 15,
        expectedPlantSortId: 14,
    },
];

test('requires admin authorization before lookup or mutation', async () => {
    const error = new Error('Unauthorized');
    auth.mock.mockImplementationOnce(async () => {
        throw error;
    });

    await assert.rejects(
        bulkScheduleAction({ type: 'approve', targets }),
        error,
    );
    assert.deepEqual(auth.mock.calls[0]?.arguments, [['admin']]);
    assert.equal(getRaisedBedFieldContext.mock.callCount(), 0);
    assert.equal(acceptOperationAction.mock.callCount(), 0);
    assert.equal(acceptRaisedBedFieldAction.mock.callCount(), 0);
});

test('rejects duplicate or malformed targets and nonexistent dates before any mutation', async () => {
    const requests: BulkScheduleRequest[] = [
        { type: 'approve', targets: [] },
        { type: 'approve', targets: [...targets, ...targets] },
        {
            type: 'approve',
            targets: [
                {
                    kind: 'operation',
                    id: 1,
                    entityId: 5,
                    taskVersionEventId: 0,
                },
            ],
        },
        { type: 'reschedule', scheduledDate: '2027-02-29', targets },
        {
            type: 'cancel',
            reason: '   ',
            shouldRefund: true,
            shouldNotify: false,
            targets,
        },
    ];
    for (const invalid of requests) {
        const result = await bulkScheduleAction(invalid);
        assert.ok(!Array.isArray(result) && !result.success);
    }

    assert.equal(acceptOperationAction.mock.callCount(), 0);
    assert.equal(rescheduleOperationAction.mock.callCount(), 0);
    assert.equal(cancelOperationAction.mock.callCount(), 0);
    assert.equal(revalidatePath.mock.callCount(), 0);
});

test('returns a stale operation and successful field result with separate identities', async () => {
    assert.deepEqual(await bulkScheduleAction({ type: 'approve', targets }), [
        {
            key: 'operation:1',
            success: false,
            message: 'Radnja se u međuvremenu promijenila.',
        },
        {
            key: 'field:1',
            success: true,
            scheduleTaskVersions: [
                { key: 'field:1', previous: 15, current: 16 },
            ],
        },
    ]);
    assert.deepEqual(
        acceptOperationAction.mock.calls[0]?.arguments,
        [1, 5, 10],
    );
    assert.deepEqual(
        acceptRaisedBedFieldAction.mock.calls[0]?.arguments,
        [8, 0, 13, 14, 15, 1],
    );
});

test('passes shared assignment and scheduling options to both task types', async () => {
    const assignedUserIds = ['farmer'];
    await bulkScheduleAction({ type: 'assign', assignedUserIds, targets });
    assert.deepEqual(assignOperationUserAction.mock.calls[0]?.arguments, [
        1,
        5,
        10,
        assignedUserIds,
    ]);
    assert.deepEqual(assignRaisedBedFieldUserAction.mock.calls[0]?.arguments, [
        1,
        13,
        14,
        15,
        assignedUserIds,
    ]);

    await bulkScheduleAction({
        type: 'reschedule',
        scheduledDate: '2028-02-29',
        targets,
    });
    const operation = rescheduleOperationAction.mock.calls[0]?.arguments[0];
    const [field, fieldId] =
        rescheduleRaisedBedFieldAction.mock.calls[0]?.arguments ?? [];
    assert.equal(operation?.get('scheduledDate'), '2028-02-29');
    assert.equal(operation?.get('expectedTaskVersionEventId'), '10');
    assert.equal(field?.get('scheduledDate'), '2028-02-29');
    assert.equal(field?.get('expectedPlantCycleVersionEventId'), '15');
    assert.equal(fieldId, 1);
});

test('keeps cancellation options per task type and isolates thrown failures', async (context) => {
    context.mock.method(console, 'error', () => {});
    cancelOperationAction.mock.mockImplementationOnce(async () => {
        throw new Error('Internal cancellation error');
    });
    const result = await bulkScheduleAction({
        type: 'cancel',
        reason: 'Zatvaranje',
        shouldRefund: false,
        shouldNotify: true,
        targets,
    });
    const operation = cancelOperationAction.mock.calls[0]?.arguments[0];
    const [field, fieldId] =
        cancelRaisedBedFieldAction.mock.calls[0]?.arguments ?? [];
    assert.equal(operation?.get('shouldRefund'), 'false');
    assert.equal(operation?.get('shouldNotify'), 'true');
    assert.equal(field?.get('reason'), 'Zatvaranje');
    assert.equal(field?.get('shouldRefund'), null);
    assert.equal(field?.get('shouldNotify'), null);
    assert.equal(fieldId, 1);
    assert.ok(Array.isArray(result));
    assert.equal(result[0]?.key, 'operation:1');
    assert.equal(result[0]?.success, false);
    assert.doesNotMatch(JSON.stringify(result), /Internal cancellation error/);
    assert.deepEqual(result[1], { key: 'field:1', success: true });
    assert.deepEqual(revalidatePath.mock.calls.at(-1)?.arguments, [
        '/admin/schedule',
    ]);
});
