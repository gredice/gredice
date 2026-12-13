import { type getAllTimeSlots, TimeSlotStatuses } from '@gredice/storage';
import { NoDataPlaceholder } from '../../../../components/shared/placeholders/NoDataPlaceholder';
import { groupDeliveryRequests } from './DeliveryRequestGroups';
import { DeliveryRequestListItem } from './DeliveryRequestListItem';
import type { DeliveryRequestDetails } from './DeliveryRequestListTypes';
import { DeliveryRequestSlotsProvider } from './DeliveryRequestSlotsProvider';
import {
    type DeliveryRequestSlotOption,
    toDeliveryRequestMode,
} from './DeliveryRequestTypes';

export function DeliveryRequestsList({
    visible,
    hiddenByGroup,
    legacy,
    invalid,
    total,
    now,
    timeSlots,
}: {
    visible: DeliveryRequestDetails[];
    hiddenByGroup: Map<string, number>;
    legacy: boolean;
    invalid: boolean;
    total: number;
    now: Date;
    timeSlots: Awaited<ReturnType<typeof getAllTimeSlots>>;
}) {
    const sortedDeliveryRequests = visible.toSorted((a, b) => {
        const aSlot = a.slot?.startAt;
        const bSlot = b.slot?.startAt;

        if (!aSlot && !bSlot) return 0;
        if (!aSlot) return 1;
        if (!bSlot) return -1;

        const aFuture = aSlot >= now;
        const bFuture = bSlot >= now;

        if (aFuture && !bFuture) return -1;
        if (!aFuture && bFuture) return 1;

        if (aFuture && bFuture) {
            return aSlot.getTime() - bSlot.getTime();
        }

        return bSlot.getTime() - aSlot.getTime();
    });
    const deliveryRequestGroups = groupDeliveryRequests(sortedDeliveryRequests);
    const slotOptions: DeliveryRequestSlotOption[] = timeSlots
        .filter(
            (slot) =>
                slot.status === TimeSlotStatuses.SCHEDULED &&
                slot.startAt >= now,
        )
        .toSorted((a, b) => a.startAt.getTime() - b.startAt.getTime())
        .map((slot) => ({
            id: slot.id,
            startAt: slot.startAt,
            endAt: slot.endAt,
            type: toDeliveryRequestMode(slot.type),
        }));

    return (
        <DeliveryRequestSlotsProvider slots={slotOptions}>
            <div className="min-w-0">
                <p className="px-4 py-2 text-sm text-muted-foreground">
                    Zahtjevi · {visible.length} od {total}
                    {legacy &&
                        ' · Prema terminu ili datumu izrade ako termin nije dodijeljen'}
                </p>
                {invalid ? (
                    <p role="alert" className="p-4 text-sm">
                        Neki filtri više nisu dostupni. Uredite ih ili očistite
                        filtre za prikaz zahtjeva.
                    </p>
                ) : deliveryRequestGroups.length === 0 ? (
                    <div className="p-4">
                        <NoDataPlaceholder>
                            Nema zahtjeva za dostavu
                        </NoDataPlaceholder>
                    </div>
                ) : (
                    <ul className="divide-y">
                        {deliveryRequestGroups.map((group) => (
                            <DeliveryRequestListItem
                                key={group.key}
                                group={group}
                                hiddenCount={hiddenByGroup.get(group.key) ?? 0}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </DeliveryRequestSlotsProvider>
    );
}
