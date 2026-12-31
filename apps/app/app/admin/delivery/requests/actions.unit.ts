import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

process.env.TZ = 'UTC';

class DeliveryRequestSlotChangeError extends Error {
    readonly state: string;
    constructor(state: string) {
        super('Cannot change the slot');
        this.state = state;
    }
}
class DeliveryRunAssignmentError extends Error {
    readonly code = 'active-assignment-exists';
}
// Next.js shows the sign-in page through a thrown error.
class SignInNeededError extends Error {}

const request = {
    id: 'request-1',
    accountId: 'account-1',
    mode: 'delivery',
    state: 'confirmed',
    slot: {
        startAt: new Date('2099-01-05T09:00:00.000Z'),
        endAt: new Date('2099-01-05T11:00:00.000Z'),
    },
};

const auth = mock.fn(async (_roles: string[]) => ({ userId: 'admin-1' }));
const revalidatePath = mock.fn();
const getDeliveryRequest = mock.fn(async (_id: string) => request);
const getDeliveryRequestCore = mock.fn(async (_id: string) => ({
    state: 'cancelled',
    slot: { id: 7 },
}));
const changeDeliveryRequestSlot = mock.fn(
    async (_id: string, _slotId: number) => true,
);
const uncancelDeliveryRequest = mock.fn(async (_id: string) => true);
const confirmDeliveryRequest = mock.fn(async (_id: string) => true);
const prepareDeliveryRequest = mock.fn(async (_id: string) => true);
const readyDeliveryRequest = mock.fn(async (_id: string) => true);
const fulfillDeliveryRequest = mock.fn(async (_id: string) => true);
const cancelDeliveryRequest = mock.fn(async (..._args: unknown[]) => true);
const createNotification = mock.fn(
    async (_notification: { header: string; content: string }) => 'id',
);
const notifyDeliveryRequestEvent = mock.fn(async (..._args: unknown[]) => {});
const notifyDeliveryCancelled = mock.fn(async (_id: string) => true);
const notifyDeliveryRequestGroupEvent = mock.fn(
    async (..._args: unknown[]) => {},
);
const consoleError = mock.method(console, 'error', () => {});

mock.module('@gredice/storage', {
    namedExports: {
        DeliveryRequestSlotChangeError,
        DeliveryRequestStates: {
            PENDING: 'pending',
            CONFIRMED: 'confirmed',
            PREPARING: 'preparing',
            READY: 'ready',
            FULFILLED: 'fulfilled',
            CANCELLED: 'cancelled',
        },
        DeliveryRunAssignmentError,
        // The request was cancelled after the group was opened.
        advanceDeliveryRequestFromState: async () => false,
        cancelDeliveryRequest,
        changeDeliveryRequestSlot,
        confirmDeliveryRequest,
        createNotification,
        fulfillDeliveryRequest,
        getDeliveryRequest,
        getDeliveryRequestCore,
        prepareDeliveryRequest,
        readyDeliveryRequest,
        uncancelDeliveryRequest,
    },
});
mock.module('@gredice/notifications', {
    namedExports: {
        notifyDeliveryRequestEvent,
        notifyDeliveryRequestGroupEvent,
    },
});
mock.module('next/cache', { namedExports: { revalidatePath } });
mock.module('next/navigation', {
    namedExports: {
        unstable_rethrow: (error: unknown) => {
            if (error instanceof SignInNeededError) throw error;
        },
    },
});
mock.module('../../../../lib/auth/auth.ts', { namedExports: { auth } });
mock.module('../../../../../api/lib/delivery/emailNotifications.ts', {
    namedExports: { notifyDeliveryCancelled },
});

const {
    changeDeliveryRequestSlotAction,
    progressDeliveryRequestGroupStatusAction,
    restoreDeliveryRequestAction,
    updateDeliveryRequestStatusAction,
} = await import('./actions.ts');

function form(fields: Record<string, string>) {
    const formData = new FormData();
    formData.set('requestId', request.id);
    for (const [name, value] of Object.entries(fields)) {
        formData.set(name, value);
    }
    return formData;
}

function customerMessages() {
    return createNotification.mock.calls.map(({ arguments: [message] }) => ({
        ...message,
        timestamp: undefined,
    }));
}

beforeEach(() => {
    for (const mocked of [
        changeDeliveryRequestSlot,
        uncancelDeliveryRequest,
        confirmDeliveryRequest,
        prepareDeliveryRequest,
        readyDeliveryRequest,
        fulfillDeliveryRequest,
        cancelDeliveryRequest,
        createNotification,
        notifyDeliveryRequestEvent,
        notifyDeliveryRequestGroupEvent,
        notifyDeliveryCancelled,
        revalidatePath,
        consoleError,
    ]) {
        mocked.mock.resetCalls();
    }
});

test('a moved delivery tells the customer the new time in Zagreb', async () => {
    const result = await changeDeliveryRequestSlotAction(
        null,
        form({ slotId: '7' }),
    );

    assert.equal(result.success, true);
    assert.deepEqual(changeDeliveryRequestSlot.mock.calls[0]?.arguments, [
        request.id,
        7,
    ]);
    assert.deepEqual(customerMessages(), [
        {
            accountId: 'account-1',
            header: 'Termin dostave promijenjen',
            content:
                'Tvoj termin dostave je promijenjen. Novi termin: Ponedjeljak, 5. siječnja 2099. od 10:00 do 12:00.',
            timestamp: undefined,
        },
    ]);
    assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 1);
    assert.deepEqual(revalidatePath.mock.calls[0]?.arguments, [
        '/admin/delivery/requests',
    ]);
});

test('the slot it already had is not announced to anyone', async () => {
    changeDeliveryRequestSlot.mock.mockImplementationOnce(async () => false);

    const result = await changeDeliveryRequestSlotAction(
        null,
        form({ slotId: '7' }),
    );

    assert.equal(result.success, true);
    assert.equal(createNotification.mock.callCount(), 0);
    assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 0);
});

for (const [state, word] of [
    ['cancelled', 'otkazan'],
    ['fulfilled', 'već ispunjen'],
] as const) {
    test(`an old page cannot move a ${state} request and says why`, async () => {
        changeDeliveryRequestSlot.mock.mockImplementationOnce(async () => {
            throw new DeliveryRequestSlotChangeError(state);
        });

        const result = await changeDeliveryRequestSlotAction(
            null,
            form({ slotId: '7' }),
        );

        assert.deepEqual(result, {
            success: false,
            message: `Zahtjev je ${word} pa se termin ne može promijeniti. Osvježi stranicu.`,
        });
        assert.equal(createNotification.mock.callCount(), 0);
        assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 0);
    });
}

test('a request on an active route still says so', async () => {
    changeDeliveryRequestSlot.mock.mockImplementationOnce(async () => {
        throw new DeliveryRunAssignmentError('Active assignment');
    });

    const result = await changeDeliveryRequestSlotAction(
        null,
        form({ slotId: '7' }),
    );

    assert.deepEqual(result, {
        success: false,
        code: 'active-assignment-exists',
        message:
            'Termin je dio aktivne dostavne rute. Najprije napusti rutu ili oporavi dostavu.',
    });
    assert.equal(createNotification.mock.callCount(), 0);
});

test('restoring a cancelled delivery tells the customer once', async () => {
    const result = await restoreDeliveryRequestAction(null, form({}));

    assert.equal(result.success, true);
    assert.equal(uncancelDeliveryRequest.mock.callCount(), 1);
    assert.deepEqual(customerMessages(), [
        {
            accountId: 'account-1',
            header: 'Dostava je ponovno potvrđena',
            content:
                'Tvoja dostava je ponovno potvrđena. Termin: Ponedjeljak, 5. siječnja 2099. od 10:00 do 12:00.',
            timestamp: undefined,
        },
    ]);
    assert.deepEqual(notifyDeliveryRequestEvent.mock.calls[0]?.arguments, [
        request.id,
        'updated',
        { status: 'confirmed' },
    ]);
    assert.equal(revalidatePath.mock.callCount(), 1);
});

test('a customer who collects the order reads about the collection', async () => {
    getDeliveryRequest.mock.mockImplementation(async () => ({
        ...request,
        mode: 'pickup',
    }));
    try {
        await restoreDeliveryRequestAction(null, form({}));
        await changeDeliveryRequestSlotAction(null, form({ slotId: '7' }));
    } finally {
        getDeliveryRequest.mock.mockImplementation(async () => request);
    }

    assert.deepEqual(
        customerMessages().map(({ header }) => header),
        ['Preuzimanje je ponovno potvrđeno', 'Termin preuzimanja promijenjen'],
    );
});

test('a delivery that is no longer cancelled is not announced again', async () => {
    uncancelDeliveryRequest.mock.mockImplementationOnce(async () => false);

    const result = await restoreDeliveryRequestAction(null, form({}));

    assert.equal(result.success, true);
    assert.equal(createNotification.mock.callCount(), 0);
    assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 0);
    assert.equal(revalidatePath.mock.callCount(), 1);
});

for (const [name, act] of [
    [
        'slot change',
        () => changeDeliveryRequestSlotAction(null, form({ slotId: '7' })),
    ],
    ['restore', () => restoreDeliveryRequestAction(null, form({}))],
] as const) {
    test(`a ${name} without a session saves nothing and leads to signing in`, async () => {
        auth.mock.mockImplementationOnce(async () => {
            throw new SignInNeededError();
        });

        await assert.rejects(act(), SignInNeededError);
        assert.equal(changeDeliveryRequestSlot.mock.callCount(), 0);
        assert.equal(uncancelDeliveryRequest.mock.callCount(), 0);
        assert.equal(createNotification.mock.callCount(), 0);
    });

    test(`a failed message keeps the ${name} and tells the admin`, async () => {
        createNotification.mock.mockImplementationOnce(async () => {
            throw new Error('Notifications are down');
        });

        const result = await act();

        assert.equal(result.success, true);
        assert.ok('notificationFailed' in result && result.notificationFailed);
        assert.match(result.message, /obavijest kupcu nije poslana/);
        assert.equal(cancelDeliveryRequest.mock.callCount(), 0);
        assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 1);
        assert.equal(revalidatePath.mock.callCount(), 1);
    });
}

test('an ordinary confirmation tells only the team', async () => {
    const result = await updateDeliveryRequestStatusAction(
        null,
        form({ status: 'confirmed' }),
    );

    assert.equal(result.success, true);
    assert.equal(confirmDeliveryRequest.mock.callCount(), 1);
    assert.equal(uncancelDeliveryRequest.mock.callCount(), 0);
    assert.equal(createNotification.mock.callCount(), 0);
    assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 1);
});

for (const [status, advance] of [
    ['confirmed', confirmDeliveryRequest],
    ['preparing', prepareDeliveryRequest],
    ['ready', readyDeliveryRequest],
    ['fulfilled', fulfillDeliveryRequest],
    ['cancelled', cancelDeliveryRequest],
] as const) {
    test(`"${status}" from an old page leaves a cancelled delivery as it is`, async () => {
        getDeliveryRequest.mock.mockImplementationOnce(async () => ({
            ...request,
            state: 'cancelled',
        }));

        const result = await updateDeliveryRequestStatusAction(
            null,
            form({ status }),
        );

        assert.deepEqual(result, {
            success: false,
            message: 'Zahtjev je u međuvremenu otkazan. Osvježi stranicu.',
        });
        assert.equal(advance.mock.callCount(), 0);
        assert.equal(uncancelDeliveryRequest.mock.callCount(), 0);
        assert.equal(createNotification.mock.callCount(), 0);
        assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 0);
        assert.equal(notifyDeliveryCancelled.mock.callCount(), 0);
    });
}

for (const [status, advance, state, answer] of [
    [
        'confirmed',
        confirmDeliveryRequest,
        'confirmed',
        {
            success: true,
            notificationFailed: false,
            message: 'Status zahtjeva je uspješno ažuriran',
        },
    ],
    [
        'confirmed',
        confirmDeliveryRequest,
        'cancelled',
        {
            success: false,
            message: 'Zahtjev je u međuvremenu otkazan. Osvježi stranicu.',
        },
    ],
    [
        'cancelled',
        cancelDeliveryRequest,
        'cancelled',
        {
            success: false,
            message: 'Zahtjev je u međuvremenu otkazan. Osvježi stranicu.',
        },
    ],
] as const) {
    test(`"${status}" says nothing to anybody when it became "${state}" at the same moment`, async () => {
        // Both read the request before either of them changed it.
        advance.mock.mockImplementationOnce(async () => false);
        getDeliveryRequestCore.mock.mockImplementationOnce(async () => ({
            state,
            slot: { id: 7 },
        }));

        const result = await updateDeliveryRequestStatusAction(
            null,
            form({ status }),
        );

        assert.deepEqual(result, answer);
        assert.equal(advance.mock.callCount(), 1);
        assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 0);
        assert.equal(notifyDeliveryCancelled.mock.callCount(), 0);
    });
}

test('cancelling a delivery emails the customer and tells the team', async () => {
    const result = await updateDeliveryRequestStatusAction(
        null,
        form({ status: 'cancelled', cancelReason: 'Kiša' }),
    );

    assert.equal(result.success, true);
    assert.deepEqual(cancelDeliveryRequest.mock.calls[0]?.arguments, [
        request.id,
        'admin',
        'Kiša',
        undefined,
        'admin-1',
    ]);
    assert.equal(notifyDeliveryCancelled.mock.callCount(), 1);
    assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 1);
});

test('a failed message to the team hides neither the change nor the email', async () => {
    notifyDeliveryRequestEvent.mock.mockImplementationOnce(async () => {
        throw new Error('The database is down');
    });

    const result = await updateDeliveryRequestStatusAction(
        null,
        form({ status: 'cancelled', cancelReason: 'Kiša' }),
    );

    assert.deepEqual(result, {
        success: true,
        notificationFailed: false,
        message: 'Status zahtjeva je uspješno ažuriran',
    });
    assert.equal(notifyDeliveryCancelled.mock.callCount(), 1);
    assert.equal(consoleError.mock.callCount(), 1);
});

for (const { mode, notificationFailed, message } of [
    {
        mode: 'delivery',
        notificationFailed: true,
        message:
            'Zahtjev je otkazan, ali obavijest kupcu nije poslana. Javi se kupcu.',
    },
    // There is no such email, and the dialog says so before the cancellation.
    {
        mode: 'pickup',
        notificationFailed: false,
        message: 'Status zahtjeva je uspješno ažuriran',
    },
]) {
    test(`a cancelled ${mode} without an email is ${notificationFailed ? '' : 'not '}reported as such`, async () => {
        getDeliveryRequest.mock.mockImplementationOnce(async () => ({
            ...request,
            mode,
        }));
        notifyDeliveryCancelled.mock.mockImplementationOnce(async () => false);

        const result = await updateDeliveryRequestStatusAction(
            null,
            form({ status: 'cancelled' }),
        );

        assert.deepEqual(result, {
            success: true,
            notificationFailed,
            message,
        });
        assert.equal(notifyDeliveryRequestEvent.mock.callCount(), 1);
    });
}

test('a group skips a delivery cancelled in the meantime and tells nobody', async () => {
    const result = await progressDeliveryRequestGroupStatusAction(
        [{ id: request.id, state: 'confirmed', slotId: 7 }],
        'apply',
    );

    assert.deepEqual(result, {
        outcomes: [
            { id: request.id, result: 'changed', currentState: 'cancelled' },
        ],
        notificationFailed: false,
    });
    assert.equal(notifyDeliveryRequestGroupEvent.mock.callCount(), 0);
    assert.equal(notifyDeliveryCancelled.mock.callCount(), 0);
});
