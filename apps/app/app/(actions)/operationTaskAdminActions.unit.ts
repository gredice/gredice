import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { OperationTaskAdminValues } from '@gredice/storage/operationTaskAdministration';

const { OperationTargetConflictError } = await import('@gredice/storage');

const saved: OperationTaskAdminValues[] = [];
let currentStatus: OperationTaskAdminValues['status'] = 'planned';

mock.module('@gredice/storage', {
    namedExports: {
        OperationTargetConflictError,
        administerOperationTask: async ({
            values,
        }: {
            values: OperationTaskAdminValues;
        }) => {
            saved.push(values);
        },
        getOperationById: async () => ({ id: 12, status: currentStatus }),
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: { auth: async () => ({ userId: 'admin-test' }) },
});

const { updateOperationTaskAdminAction } = await import(
    './operationTaskAdminActions.ts'
);

const date = '2026-12-26T08:15:30.123Z';

function values(status: OperationTaskAdminValues['status']) {
    return {
        entityId: 169,
        status,
        isAccepted: false,
        assignedUserIds: [],
        timestamp: date,
        createdAt: date,
        assignedAt: null,
        scheduledDate: date,
        scheduledAt: date,
        completedAt: null,
        verifiedAt: null,
        blockedAt: null,
        canceledAt: status === 'canceled' ? date : null,
        requestNote: '',
        blockReasonCode: '',
        blockReasonLabel: '',
        blockNote: '',
        error: '',
        errorCode: '',
        cancelReason: '',
    } satisfies OperationTaskAdminValues;
}

test.beforeEach(() => {
    saved.length = 0;
});

for (const status of ['new', 'planned', 'completed', 'blocked'] as const) {
    test(`a ${status} task is not cancelled from the editor`, async () => {
        currentStatus = status;
        const result = await updateOperationTaskAdminAction(
            12,
            42,
            values('canceled'),
        );

        assert.equal(result.success, false);
        assert.match(result.message ?? '', /„Otkaži operaciju”/);
        assert.deepEqual(saved, []);
    });
}

test('a cancelled task can still be corrected', async () => {
    currentStatus = 'canceled';
    const correction = { ...values('canceled'), cancelReason: 'Kiša' };
    const result = await updateOperationTaskAdminAction(12, 42, correction);

    assert.equal(result.success, true);
    assert.deepEqual(saved, [correction]);
});

test('other status changes are saved as before', async () => {
    currentStatus = 'canceled';
    const result = await updateOperationTaskAdminAction(
        12,
        42,
        values('planned'),
    );

    assert.equal(result.success, true);
    assert.equal(saved.length, 1);
});
