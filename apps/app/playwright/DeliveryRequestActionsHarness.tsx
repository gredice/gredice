import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useState } from 'react';
import { DeliveryRequestCancelButton } from '../app/admin/delivery/requests/DeliveryRequestCancelButton';
import { DeliveryRequestNoticeProvider } from '../app/admin/delivery/requests/DeliveryRequestNoticeProvider';
import { DeliveryRequestSlotAction } from '../app/admin/delivery/requests/DeliveryRequestSlotAction';
import { DeliveryRequestSlotsProvider } from '../app/admin/delivery/requests/DeliveryRequestSlotsProvider';
import { DeliveryRequestStatusAction } from '../app/admin/delivery/requests/DeliveryRequestStatusAction';
import type {
    DeliveryRequestMode,
    DeliveryRequestSlotOption,
} from '../app/admin/delivery/requests/DeliveryRequestTypes';

const openSlots: DeliveryRequestSlotOption[] = [
    {
        id: 1,
        startAt: '2099-01-05T09:00:00.000Z',
        endAt: '2099-01-05T11:00:00.000Z',
        type: 'delivery',
    },
    {
        id: 2,
        startAt: '2099-07-06T08:00:00.000Z',
        endAt: '2099-07-06T10:00:00.000Z',
        type: 'delivery',
    },
];
const passedSlot = {
    id: 3,
    startAt: '2020-01-06T09:00:00.000Z',
    endAt: '2020-01-06T11:00:00.000Z',
};

/** One request of the list. A refresh can take it out of the filtered list. */
export function DeliveryRequestActionsHarness({
    hasPassedSlot = false,
    leavesListOnRefresh = false,
    mode = 'delivery',
    state,
}: {
    hasPassedSlot?: boolean;
    leavesListOnRefresh?: boolean;
    mode?: DeliveryRequestMode;
    state: string;
}) {
    const [refreshes, setRefreshes] = useState(0);
    const request = {
        id: 'request-1',
        state,
        mode,
        operationId: 42,
        slot: hasPassedSlot ? passedSlot : openSlots[0],
    };

    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'delivery-requests',
                back() {},
                forward() {},
                refresh() {
                    setRefreshes((current) => current + 1);
                },
                replace() {},
                push() {},
                prefetch: async () => {},
            }}
        >
            <DeliveryRequestSlotsProvider slots={openSlots}>
                <DeliveryRequestNoticeProvider>
                    {!(leavesListOnRefresh && refreshes > 0) && (
                        <>
                            <DeliveryRequestStatusAction
                                label="Ana Primjer"
                                request={request}
                            />
                            <DeliveryRequestSlotAction
                                label="Ana Primjer"
                                request={request}
                            />
                            <DeliveryRequestCancelButton
                                label="Ana Primjer"
                                request={request}
                            />
                        </>
                    )}
                </DeliveryRequestNoticeProvider>
            </DeliveryRequestSlotsProvider>
            <output aria-label="Osvježavanja">{refreshes}</output>
        </AppRouterContext.Provider>
    );
}
