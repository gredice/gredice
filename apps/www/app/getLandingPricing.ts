import { cache } from 'react';
import { getHqLocationsData } from '../lib/getHqLocationsData';
import { getOperationsData } from '../lib/plants/getOperationsData';
import { getPlantsData } from '../lib/plants/getPlantsData';
import { KnownPages } from '../src/KnownPages';
import { cacheLandingDirectoryData } from './cacheLandingData';
import {
    buildDeliveryPricingRows,
    buildOperationPricingRows,
    buildPlantPricingRows,
} from './cjenik/pricingRows';
import { summarizeLandingPricing } from './landingPricingSummary';

async function loadLandingPricing() {
    const [plants, operations, hqLocations] = await Promise.all([
        getPlantsData(),
        getOperationsData(),
        getHqLocationsData(),
    ]);

    return summarizeLandingPricing({
        plantRows: buildPlantPricingRows(plants, []),
        operationRows: buildOperationPricingRows(operations),
        deliveryRows: buildDeliveryPricingRows(
            hqLocations,
            KnownPages.Delivery,
        ),
    });
}

const readDailyLandingPricing = cacheLandingDirectoryData(
    'pricing',
    loadLandingPricing,
);

async function getPricing(read: typeof loadLandingPricing) {
    try {
        return await read();
    } catch (error) {
        console.error('Failed to load landing pricing', error);
        return null;
    }
}

export const getLandingPricing = cache(() => getPricing(loadLandingPricing));
export const getDailyLandingPricing = cache(() =>
    getPricing(readDailyLandingPricing),
);
