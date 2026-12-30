import { formatDeliveryWindow } from '@gredice/js/delivery';
import type { DeliveryRequestMode } from './DeliveryRequestTypes';

type DeliverySlot = { startAt: Date; endAt: Date };

// Always in Zagreb time: the server may run in another zone than the customer.
function formatSlot({ startAt, endAt }: DeliverySlot) {
    return formatDeliveryWindow(startAt, endAt, { timeZone: 'Europe/Zagreb' });
}

export function deliverySlotChangedCopy({
    mode,
    slot,
}: {
    mode: DeliveryRequestMode | undefined;
    slot: DeliverySlot;
}) {
    const subject = mode === 'pickup' ? 'preuzimanja' : 'dostave';
    return {
        header: `Termin ${subject} promijenjen`,
        content: `Tvoj termin ${subject} je promijenjen. Novi termin: ${formatSlot(slot)}.`,
    };
}

/** The slot can pass while a request is cancelled. Then no time is promised. */
export function deliveryRestoredCopy({
    mode,
    now,
    slot,
}: {
    mode: DeliveryRequestMode | undefined;
    now: Date;
    slot: DeliverySlot | undefined;
}) {
    const isPickup = mode === 'pickup';
    const confirmed = isPickup
        ? 'Tvoje preuzimanje je ponovno potvrđeno.'
        : 'Tvoja dostava je ponovno potvrđena.';
    return {
        header: isPickup
            ? 'Preuzimanje je ponovno potvrđeno'
            : 'Dostava je ponovno potvrđena',
        content:
            slot && slot.endAt > now
                ? `${confirmed} Termin: ${formatSlot(slot)}.`
                : `${confirmed} Novi termin javit ćemo ti naknadno.`,
    };
}
