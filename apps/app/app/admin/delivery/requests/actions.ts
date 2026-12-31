'use server';

import {
    notifyDeliveryRequestEvent,
    notifyDeliveryRequestGroupEvent,
} from '@gredice/notifications';
import {
    advanceDeliveryRequestFromState,
    cancelDeliveryRequest,
    changeDeliveryRequestSlot,
    confirmDeliveryRequest,
    createNotification,
    DeliveryRequestSlotChangeError,
    DeliveryRequestStates,
    DeliveryRunAssignmentError,
    fulfillDeliveryRequest,
    getDeliveryRequest,
    getDeliveryRequestCore,
    prepareDeliveryRequest,
    readyDeliveryRequest,
    uncancelDeliveryRequest,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { notifyDeliveryCancelled } from '../../../../../api/lib/delivery/emailNotifications';
import { auth } from '../../../../lib/auth/auth';
import { formText } from '../../../../lib/utils/formValues';
import { hasDeliveryEmails } from './DeliveryRequestStatusFlow';
import {
    deliveryRestoredCopy,
    deliverySlotChangedCopy,
} from './deliveryNotificationCopy';
import {
    progressDeliveryRequestGroup,
    type ReviewedRequest,
} from './progressDeliveryRequestGroup';

type DeliveryRequest = NonNullable<
    Awaited<ReturnType<typeof getDeliveryRequest>>
>;

// The change is already saved. A failed message must not undo it or look like a
// failed change, so the caller tells the admin that the customer does not know.
async function notifyCustomer(
    requestId: string,
    getCopy: (
        request: DeliveryRequest,
    ) => { header: string; content: string } | undefined,
) {
    try {
        const request = await getDeliveryRequest(requestId);
        const copy = request && getCopy(request);
        if (!copy) return false;

        await createNotification({
            accountId: request.accountId,
            ...copy,
            timestamp: new Date(),
        });
        return true;
    } catch (error) {
        console.error('Failed to notify the customer about a delivery change', {
            requestId,
            error,
        });
        return false;
    }
}

// The same for the farm. It also sees the change in the admin.
async function notifyFarm(
    ...message: Parameters<typeof notifyDeliveryRequestEvent>
) {
    try {
        await notifyDeliveryRequestEvent(...message);
    } catch (error) {
        console.error('Failed to notify the farm about a delivery change', {
            requestId: message[0],
            error,
        });
    }
}

/** Returns `null` when the request turns out to be cancelled already. */
async function applyDeliveryRequestStatus({
    requestId,
    status,
    cancelReason,
    notes,
    actorUserId,
}: {
    requestId: string;
    status: string;
    cancelReason?: string;
    notes?: string;
    actorUserId: string;
}) {
    const request = await getDeliveryRequest(requestId);

    if (!request) {
        throw new Error('Zahtjev za dostavu nije pronađen');
    }

    // A page opened earlier can still offer the next step. Restoring asks first
    // and messages the customer, so only restoreDeliveryRequestAction does it.
    // Cancelling once more would message the customer a second time.
    if (request.state === DeliveryRequestStates.CANCELLED) {
        return null;
    }

    // TODO: Refactor this so we don't call 3 similar requests for each
    //       status change, notification should be piped through notification service
    //       which should send emails to users and slack messages to admins
    let changed: boolean;
    if (status === DeliveryRequestStates.CONFIRMED) {
        changed = await confirmDeliveryRequest(requestId);
    } else if (status === DeliveryRequestStates.CANCELLED) {
        changed = await cancelDeliveryRequest(
            requestId,
            'admin',
            cancelReason ?? '',
            notes,
            actorUserId,
        );
    } else if (status === DeliveryRequestStates.PREPARING) {
        changed = await prepareDeliveryRequest(requestId);
    } else if (status === DeliveryRequestStates.READY) {
        changed = await readyDeliveryRequest(requestId);
    } else if (status === DeliveryRequestStates.FULFILLED) {
        changed = await fulfillDeliveryRequest(requestId, notes);
    } else {
        throw new Error('Nepoznat status zahtjeva');
    }

    // Somebody was faster and has told the farm and the customer already: with
    // the same step, or with a cancellation, which no step replaces.
    if (!changed) {
        const current = await getDeliveryRequestCore(requestId);
        return current?.state === DeliveryRequestStates.CANCELLED
            ? null
            : { notificationFailed: false };
    }

    if (status !== DeliveryRequestStates.CANCELLED) {
        await notifyFarm(requestId, 'updated', { status, note: notes });
        return { notificationFailed: false };
    }

    const isCustomerTold = await notifyDeliveryCancelled(requestId);
    await notifyFarm(requestId, 'cancelled', {
        reason: cancelReason,
        note: notes,
        status,
    });
    return {
        // Where there are no emails, the dialog has already said so.
        notificationFailed: !isCustomerTold && hasDeliveryEmails(request),
    };
}

export async function updateDeliveryRequestStatusAction(
    _prevState: unknown,
    formData: FormData,
) {
    try {
        const { userId } = await auth(['admin']);

        const requestIdValue = formData.get('requestId');
        const statusValue = formData.get('status');
        const cancelReasonValue = formData.get('cancelReason');
        const notesValue = formData.get('notes');
        const requestId =
            typeof requestIdValue === 'string' ? requestIdValue : '';
        const status = typeof statusValue === 'string' ? statusValue : '';
        const cancelReason =
            typeof cancelReasonValue === 'string'
                ? cancelReasonValue
                : undefined;
        const notes =
            typeof notesValue === 'string' && notesValue.length > 0
                ? notesValue
                : undefined;

        if (!requestId || !status) {
            return {
                success: false,
                message: 'Molimo popunite sva obavezna polja',
            };
        }

        const applied = await applyDeliveryRequestStatus({
            requestId,
            status,
            cancelReason,
            notes,
            actorUserId: userId,
        });
        if (!applied) {
            return {
                success: false,
                message: 'Zahtjev je u međuvremenu otkazan. Osvježi stranicu.',
            };
        }

        revalidatePath('/admin/delivery/requests');

        return {
            success: true,
            notificationFailed: applied.notificationFailed,
            message: applied.notificationFailed
                ? 'Zahtjev je otkazan, ali obavijest kupcu nije poslana. Javi se kupcu.'
                : 'Status zahtjeva je uspješno ažuriran',
        };
    } catch (error) {
        console.error('Error updating delivery request status:', error);
        return {
            success: false,
            message: 'Greška pri ažuriranju statusa zahtjeva',
        };
    }
}

export async function restoreDeliveryRequestAction(
    _prevState: unknown,
    formData: FormData,
) {
    try {
        await auth(['admin']);

        const requestId = formText(formData, 'requestId');
        if (!requestId) {
            return {
                success: false,
                message: 'Molimo popunite sva obavezna polja',
            };
        }

        let notificationFailed = false;
        if (await uncancelDeliveryRequest(requestId)) {
            notificationFailed = !(await notifyCustomer(
                requestId,
                ({ mode, slot }) =>
                    deliveryRestoredCopy({ mode, now: new Date(), slot }),
            ));
            await notifyFarm(requestId, 'updated', {
                status: DeliveryRequestStates.CONFIRMED,
            });
        }

        revalidatePath('/admin/delivery/requests');

        return {
            success: true,
            notificationFailed,
            message: notificationFailed
                ? 'Zahtjev je vraćen u potvrđeno, ali obavijest kupcu nije poslana. Javi se kupcu.'
                : 'Zahtjev je vraćen u potvrđeno',
        };
    } catch (error) {
        unstable_rethrow(error);
        console.error('Error restoring delivery request:', error);
        return {
            success: false,
            message: 'Greška pri vraćanju zahtjeva u potvrđeno',
        };
    }
}

export async function progressDeliveryRequestGroupStatusAction(
    requests: ReviewedRequest[],
    mode: 'apply' | 'reconcile',
) {
    await auth(['admin']);
    if (
        !Array.isArray(requests) ||
        !requests.length ||
        requests.some(
            ({ id, state, slotId }) =>
                typeof id !== 'string' ||
                !id ||
                typeof state !== 'string' ||
                (slotId !== null && !Number.isInteger(slotId)),
        ) ||
        (mode !== 'apply' && mode !== 'reconcile')
    ) {
        throw new Error('Neispravan popis zahtjeva');
    }
    const result = await progressDeliveryRequestGroup({
        requests,
        mode,
        dependencies: {
            getRequest: getDeliveryRequestCore,
            advance: advanceDeliveryRequestFromState,
            notifyGroup: async (ids) => {
                await notifyDeliveryRequestGroupEvent(ids, 'updated');
            },
        },
    });
    revalidatePath('/admin/delivery/requests');
    return result;
}

export async function changeDeliveryRequestSlotAction(
    _prevState: unknown,
    formData: FormData,
) {
    try {
        await auth(['admin']);

        const requestId = formData.get('requestId') as string;
        const slotId = Number(formData.get('slotId'));

        if (!requestId || !slotId) {
            return {
                success: false,
                message: 'Molimo popunite sva obavezna polja',
            };
        }

        let notificationFailed = false;
        if (await changeDeliveryRequestSlot(requestId, slotId)) {
            notificationFailed = !(await notifyCustomer(
                requestId,
                ({ mode, slot }) =>
                    slot && deliverySlotChangedCopy({ mode, slot }),
            ));
            await notifyFarm(requestId, 'updated');
        }

        revalidatePath('/admin/delivery/requests');

        return {
            success: true,
            notificationFailed,
            message: notificationFailed
                ? 'Termin je promijenjen, ali obavijest kupcu nije poslana. Javi se kupcu.'
                : 'Termin dostave je uspješno promijenjen',
        };
    } catch (error) {
        unstable_rethrow(error);
        console.error('Error changing delivery request slot:', error);
        if (error instanceof DeliveryRequestSlotChangeError) {
            const state =
                error.state === 'cancelled' ? 'otkazan' : 'već ispunjen';
            return {
                success: false,
                message: `Zahtjev je ${state} pa se termin ne može promijeniti. Osvježi stranicu.`,
            };
        }
        if (error instanceof DeliveryRunAssignmentError) {
            return {
                success: false,
                code: error.code,
                message:
                    'Termin je dio aktivne dostavne rute. Najprije napusti rutu ili oporavi dostavu.',
            };
        }
        return {
            success: false,
            message: 'Greška pri promjeni termina dostave',
        };
    }
}
