import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useEffect, useState } from 'react';
import { DeliveryRequestsFilters } from '../app/admin/delivery/requests/DeliveryRequestsFilters';
import { filterDeliveryRequests } from '../app/admin/delivery/requests/deliveryRequestFilters';
import { KnownPages } from '../src/KnownPages';

const now = new Date('2026-03-29T10:00:00Z');
const today = { id: 1, startAt: now };

function request(
    id: string,
    state: string,
    mode: 'pickup' | 'delivery',
    slot: typeof today | null,
) {
    return { id, operationId: 1, state, mode, slot, createdAt: now };
}

const requests = [
    request('a', 'preparing', 'pickup', today),
    request('b', 'ready', 'pickup', today),
    request('c', 'ready', 'delivery', today),
    request('d', 'pending', 'pickup', null),
    request('e', 'cancelled', 'delivery', today),
];

export function DeliveryFiltersHarness({ search = '' }: { search?: string }) {
    const [params, setParams] = useState(new URLSearchParams(search));
    useEffect(() => {
        window.history.replaceState(
            null,
            '',
            KnownPages.DeliveryRequests + (search ? `?${search}` : ''),
        );
        function popstate() {
            setParams(new URLSearchParams(window.location.search));
        }
        window.addEventListener('popstate', popstate);
        return () => window.removeEventListener('popstate', popstate);
    }, [search]);

    const { visible, counts } = filterDeliveryRequests(
        requests,
        Object.fromEntries(params),
        now,
    );
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'delivery-filters',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                push(url) {
                    window.history.pushState(null, '', url);
                    setParams(new URLSearchParams(window.location.search));
                },
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider value={KnownPages.DeliveryRequests}>
                <SearchParamsContext.Provider value={params}>
                    <DeliveryRequestsFilters
                        resultCount={visible.length}
                        counts={counts}
                    />
                    <ul aria-label="Rezultati">
                        {visible.map(({ id }) => (
                            <li key={id}>{id}</li>
                        ))}
                    </ul>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
