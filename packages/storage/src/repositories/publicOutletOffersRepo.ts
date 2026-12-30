import 'server-only';
import type { EntityStandardized } from '../@types/EntityStandardized';
import { getEntitiesFormatted } from './entitiesRepo';
import {
    getPublicOutletOffers,
    type OutletOfferWithAvailability,
} from './outletOffersRepo';

function wwwOrigin() {
    return (
        process.env.NEXT_PUBLIC_GREDICE_WWW_ORIGIN?.replace(/\/+$/u, '') ??
        'https://www.gredice.com'
    );
}

function plantSortImageUrl(plantSort: EntityStandardized) {
    return (
        plantSort.image?.cover?.url ??
        plantSort.images?.cover?.url ??
        plantSort.information?.plant?.image?.cover?.url ??
        plantSort.information?.plant?.images?.cover?.url ??
        null
    );
}

export function publicOutletOfferResponse(
    offer: Omit<OutletOfferWithAvailability, 'adminNotes'>,
    plantSort: EntityStandardized,
) {
    const imageUrls =
        offer.imageUrls.length > 0
            ? offer.imageUrls
            : plantSortImageUrl(plantSort)
              ? [plantSortImageUrl(plantSort) ?? '']
              : [];

    return {
        id: offer.id,
        plantSort: {
            id: plantSort.id,
            name:
                plantSort.information?.label ??
                plantSort.information?.name ??
                'Sadnica',
            description:
                plantSort.information?.shortDescription ??
                plantSort.information?.description ??
                null,
            imageUrl: plantSortImageUrl(plantSort),
            plant: plantSort.information?.plant
                ? {
                      id: plantSort.information.plant.id,
                      name:
                          plantSort.information.plant.information?.label ??
                          plantSort.information.plant.information?.name ??
                          null,
                  }
                : null,
        },
        sowingDate: offer.sowingDate.toISOString(),
        initialPlantStatus: offer.initialPlantStatus,
        imageUrls,
        outletPrice: offer.outletPriceCents / 100,
        comparePrice:
            typeof offer.comparePriceCents === 'number'
                ? offer.comparePriceCents / 100
                : null,
        quantity: offer.quantity,
        remainingQuantity: offer.remainingQuantity,
        reservedQuantity: offer.reservedQuantity,
        soldQuantity: offer.soldQuantity,
        startAt: offer.startAt.toISOString(),
        endAt: offer.endAt.toISOString(),
        url: `${wwwOrigin()}/outlet?offer=${offer.id}`,
    };
}

export async function getPublicOutletPlantSorts() {
    const plantSorts =
        await getEntitiesFormatted<EntityStandardized>('plantSort');
    return new Map(plantSorts.map((plantSort) => [plantSort.id, plantSort]));
}

// Project current inventory only. Never cache the list after evaluating holds.
export async function getPublicOutletOfferList({
    includeSoldOut = false,
    listOffers = getPublicOutletOffers,
    loadPlantSorts = getPublicOutletPlantSorts,
    signal,
}: {
    includeSoldOut?: boolean;
    listOffers?: typeof getPublicOutletOffers;
    loadPlantSorts?: typeof getPublicOutletPlantSorts;
    signal?: AbortSignal;
} = {}) {
    const offers = await listOffers({ includeSoldOut });
    if (!offers.length) return [];

    signal?.throwIfAborted();
    const plantSorts = await loadPlantSorts();
    // An offer may have ended while we loaded the published catalogue.
    const now = Date.now();
    return offers
        .flatMap((offer) => {
            const sort = plantSorts.get(offer.plantSortId);
            return sort && offer.endAt.getTime() > now
                ? [publicOutletOfferResponse(offer, sort)]
                : [];
        })
        .sort(
            (left, right) =>
                left.endAt.localeCompare(right.endAt) || right.id - left.id,
        );
}
