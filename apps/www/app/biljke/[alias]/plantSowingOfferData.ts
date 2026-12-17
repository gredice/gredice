import { gardenActionUrl } from '@gredice/js/gardenActions';
import { isPlantingPrice, plantingUnit } from '@gredice/js/pricing';
import { resolvePlantSowingPrice } from '../../../lib/plants/resolvePlantSowingPrice';
import { KnownPages } from '../../../src/KnownPages';

type PricedPlantEntity = Parameters<typeof resolvePlantSowingPrice>[0] & {
    store?: { availableInStore?: boolean | null } | null;
};

/** Anchor of the header's sowing offer; the phone bar appears once it scrolls away. */
export const plantSowingOfferElementId = 'ponuda-sijanja';

/** What a visitor needs to plant this plant or sort: the price and where to go. */
export function getPlantSowingOffer(
    plant: PricedPlantEntity,
    sort?: PricedPlantEntity | null,
) {
    const amount = resolvePlantSowingPrice(plant, sort)?.currentPrice;
    const price = isPlantingPrice(amount) ? amount : null;
    const availableForSowing =
        (sort?.store?.availableInStore ?? plant.store?.availableInStore) !==
        false;
    return {
        price,
        availableForSowing,
        href:
            price !== null && availableForSowing
                ? gardenActionUrl(KnownPages.GardenApp, {
                      type: 'sow',
                      plantId: plant.id,
                      sortId: sort?.id,
                  })
                : null,
    };
}

export function plantingPriceSpecification(price: number) {
    return {
        '@type': 'UnitPriceSpecification',
        price: price.toFixed(2),
        priceCurrency: 'EUR',
        referenceQuantity: {
            '@type': 'QuantitativeValue',
            value: 1,
            unitText: plantingUnit,
        },
    };
}

export type PlantSowingOfferData = ReturnType<typeof getPlantSowingOffer>;
