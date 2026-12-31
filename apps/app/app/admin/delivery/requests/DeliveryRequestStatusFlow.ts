import type { DeliveryRequestActionData } from './DeliveryRequestTypes';

export type DeliveryRequestProgressStatus =
    | 'confirmed'
    | 'preparing'
    | 'ready'
    | 'fulfilled';

export function getNextDeliveryRequestStatus(
    state: string,
): DeliveryRequestProgressStatus | undefined {
    switch (state) {
        case 'pending':
            return 'confirmed';
        case 'confirmed':
            return 'preparing';
        case 'preparing':
            return 'ready';
        case 'ready':
            return 'fulfilled';
        default:
            return undefined;
    }
}

// The emails about a ready and a cancelled request go out only for a delivery
// with a slot. See buildDeliveryEmailDetails.
export function hasDeliveryEmails({
    mode,
    slot,
}: Pick<DeliveryRequestActionData, 'mode' | 'slot'>) {
    return mode === 'delivery' && slot !== undefined;
}

// The steps other than "Spreman" tell only the team.
// See docs/delivery-notification-lifecycle.md.
export function nextStatusNotifiesCustomer(
    request: Pick<DeliveryRequestActionData, 'mode' | 'slot' | 'state'>,
) {
    return (
        getNextDeliveryRequestStatus(request.state) === 'ready' &&
        hasDeliveryEmails(request)
    );
}
