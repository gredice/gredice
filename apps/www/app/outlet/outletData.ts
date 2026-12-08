import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';

export type OutletOffer = {
    id: number;
    plantSort: {
        id: number;
        name: string;
        description: string | null;
        imageUrl: string | null;
        plant: {
            id: number;
            name: string | null;
        } | null;
    };
    sowingDate: string;
    initialPlantStatus: string;
    imageUrls: string[];
    outletPrice: number;
    comparePrice: number | null;
    quantity: number;
    remainingQuantity: number;
    reservedQuantity: number;
    soldQuantity: number;
    startAt: string;
    endAt: string;
    url: string;
};

export async function readOutletOffers() {
    return collectCursorPages<OutletOffer>(async (cursor) => {
        const response = await clientPublic().api.outlet.offers.$get(
            { query: { cursor } },
            { init: { cache: 'no-store' } },
        );
        if (!response.ok)
            throw new Error(
                `Outlet offers request failed with ${response.status}`,
            );
        return response.json();
    });
}

export async function getOutletOffers(read = readOutletOffers) {
    try {
        return await read();
    } catch (error) {
        console.error('Failed to fetch outlet offers', error);
        return [];
    }
}

export function outletOfferImage(offer: OutletOffer) {
    return offer.imageUrls[0] ?? offer.plantSort.imageUrl;
}

export function outletGardenUrl(offerId: number) {
    return `https://vrt.gredice.com/outlet?ponuda=${encodeURIComponent(offerId)}`;
}
