import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const storage = await import('@gredice/storage');

type Cancellation = { refundAmount: number };

const refunds: number[] = [];
const messages: string[] = [];
const farmNotices: string[] = [];
const task = { id: 12, entityId: 7, status: 'planned', taskVersionEventId: 40 };
let accountId: string | null = null;
let isRepeated = false;
let wasRefunded = false;

mock.module('@gredice/storage', {
    namedExports: {
        ...storage,
        cancelOperationTaskWithRefund: async ({
            refundAmount,
        }: Cancellation) => {
            refunds.push(refundAmount);
            return {
                canceledBy: 'admin-test',
                cancellationEventId: 41,
                created: !isRepeated,
                notificationRequested: true,
                operation: { ...task, accountId, status: 'canceled' },
                operatorNotificationRequested: true,
                reason: 'Kiša',
                refundAmount: wasRefunded ? 0 : refundAmount,
            };
        },
        createNotification: async ({ content }: { content: string }) => {
            messages.push(content);
            return 'notification-test';
        },
        deliverNotificationOperatorAlert: async (
            _notificationId: string,
            deliver: () => Promise<void>,
        ) => {
            await deliver();
            return { attempted: true, status: 'sent' };
        },
        getEntityFormatted: async () => ({
            information: { label: 'Zalijevanje' },
            prices: { perOperation: 1.2 },
        }),
        getOperationById: async () => ({ ...task, accountId }),
    },
});
mock.module('@gredice/notifications', {
    namedExports: {
        notifyDetailedRaisedBedInspectionVerified: async () => {},
        notifyOperationAssignedUsers: async () => {},
        notifyOperationUpdate: async (
            operationId: number,
            type: string,
            { reason }: { reason: string },
        ) => {
            farmNotices.push(`${operationId} ${type}: ${reason}`);
        },
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: { auth: async () => ({ userId: 'admin-test' }) },
});

const { cancelOperationAction } = await import('./operationActions.ts');

function cancelForm() {
    const data = new FormData();
    data.set('operationId', '12');
    data.set('expectedEntityId', '7');
    data.set('expectedTaskVersionEventId', '40');
    data.set('reason', 'Kiša');
    data.set('shouldRefund', 'true');
    data.set('shouldNotify', 'true');
    return data;
}

test.beforeEach(() => {
    refunds.length = 0;
    messages.length = 0;
    farmNotices.length = 0;
    isRepeated = false;
    wasRefunded = false;
});

test('a cancelled task gives the customer the paid sunflowers back', async () => {
    accountId = 'account-test';
    await cancelOperationAction(cancelForm());

    assert.deepEqual(refunds, [1200]);
    assert.match(messages[0] ?? '', /vraćena u iznosu od 1200/);
    assert.deepEqual(farmNotices, ['12 canceled: Kiša']);
});

test('a task that was refunded before is cancelled again without an amount', async () => {
    accountId = 'account-test';
    wasRefunded = true;
    await cancelOperationAction(cancelForm());

    assert.deepEqual(messages, [
        'Radnja **Zalijevanje** je otkazana.\nRazlog otkazivanja: Kiša',
    ]);
    assert.deepEqual(farmNotices, ['12 canceled: Kiša']);
});

test('a farm task without a customer is cancelled without a refund', async () => {
    accountId = null;
    await cancelOperationAction(cancelForm());

    // Storage refuses a refund that nobody can receive.
    assert.deepEqual(refunds, [0]);
    assert.deepEqual(messages, []);
});

test('the farm hears once about its own cancelled task', async () => {
    accountId = null;
    await cancelOperationAction(cancelForm());
    isRepeated = true;
    await cancelOperationAction(cancelForm());

    assert.deepEqual(farmNotices, ['12 canceled: Kiša']);
});
