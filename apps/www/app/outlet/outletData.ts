import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import type { publicOutletOfferResponse } from '@gredice/storage';
import 'server-only';
import { PublicApiResponseError, readPublicApi } from '../../lib/publicApiRead';

export type OutletOffer = ReturnType<typeof publicOutletOfferResponse>;

async function readOutletOffers(signal: AbortSignal) {
    return collectCursorPages<OutletOffer>(async (cursor) => {
        signal.throwIfAborted();
        const response = await clientPublic().api.outlet.offers.$get(
            { query: { cursor } },
            { init: { cache: 'no-store', signal } },
        );
        if (!response.ok) throw new PublicApiResponseError(response);
        return response.json();
    });
}

export async function getOutletOffers() {
    const offers = await readPublicApi({
        read: readOutletOffers,
        // A challenge on any page invalidates the whole paginated read.
        async recover(signal) {
            const { getPublicOutletOfferList } = await import(
                '@gredice/storage'
            );
            signal.throwIfAborted();
            return getPublicOutletOfferList({ signal });
        },
        failureMessage: 'Failed to fetch outlet offers',
        recoveryMessage: 'Recovered outlet offers after edge challenge',
    });
    return offers ?? [];
}

export function outletOfferImage(offer: OutletOffer) {
    return offer.imageUrls[0] ?? offer.plantSort.imageUrl;
}

export function outletGardenUrl(offerId: number) {
    return `https://vrt.gredice.com/outlet?ponuda=${encodeURIComponent(offerId)}`;
}
