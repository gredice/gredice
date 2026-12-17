import 'server-only';
import type {
    HqLocationsData,
    OperationData,
    PlantData,
    PlantSortData,
} from '@gredice/directory-types';
import { deliveryPricePerKilometre } from '@gredice/js/delivery';
import {
    isPlantingPrice,
    plantingUnit,
    serviceAnchorDate,
} from '@gredice/js/pricing';
import { getEntitiesFormatted } from './entitiesRepo';
import {
    getEntityAnchorPrices,
    getServiceBasePrices,
} from './entityAnchorPricesRepo';
import { getPublishedSunflowerPackages } from './sunflowerPackagesRepo';

export const publicPriceEntityTypes = [
    'plant',
    'plantSort',
    'operation',
    'hqLocations',
    'sunflowerPackage',
];

type CatalogOptions = {
    afterKey?: string;
    limit?: number;
};

/** The catalog sells cultivation, garden actions, delivery and prepaid credit;
 * harvested food is not sold here as a separate retail product. */
async function getCatalogEntries({ afterKey, limit }: CatalogOptions) {
    const [plants, sorts, operations, locations, packages] = await Promise.all([
        getEntitiesFormatted<PlantData>('plant'),
        getEntitiesFormatted<PlantSortData & { prices?: PlantData['prices'] }>(
            'plantSort',
        ),
        getEntitiesFormatted<OperationData>('operation'),
        getEntitiesFormatted<HqLocationsData>('hqLocations'),
        getPublishedSunflowerPackages(),
    ]);
    const entries = [
        ...plants.map((plant) => ({
            entityId: plant.id,
            entityTypeName: 'plant',
            name: plant.information?.name
                ? `Uzgoj: ${plant.information.name}`
                : '',
            price: plant.prices?.perPlant,
            inStore: plant.store?.availableInStore !== false,
            attributeCategory: 'prices',
            attributeName: 'perPlant',
            unit: plantingUnit,
        })),
        ...sorts.map((sort) => ({
            entityId: sort.id,
            entityTypeName: 'plantSort',
            name: sort.information?.name
                ? `Uzgoj: ${[
                      sort.information.plant?.information?.name,
                      sort.information.name,
                  ]
                      .filter(Boolean)
                      .join(' – ')}`
                : '',
            price: sort.prices?.perPlant,
            inStore:
                (sort.store?.availableInStore ??
                    sort.information?.plant?.store?.availableInStore) !== false,
            attributeCategory: 'prices',
            attributeName: 'perPlant',
            unit: plantingUnit,
        })),
        ...operations
            .filter((operation) => !operation.attributes?.internal)
            .map((operation) => ({
                entityId: operation.id,
                entityTypeName: 'operation',
                name:
                    operation.information?.label ?? operation.information?.name,
                price: operation.prices?.perOperation,
                attributeCategory: 'prices',
                attributeName: 'perOperation',
                unit: 'radnja',
            })),
        ...locations.map((location) => ({
            entityId: location.id,
            entityTypeName: 'hqLocations',
            name: location.information?.label
                ? `Dostava: ${location.information.label}`
                : '',
            price: deliveryPricePerKilometre,
            attributeCategory: 'prices',
            attributeName: 'pricePerKilometer',
            unit: 'km',
        })),
        ...packages.map((pkg) => ({
            entityId: pkg.entityId,
            entityTypeName: 'sunflowerPackage',
            name: pkg.name,
            packageCode: pkg.code,
            price: pkg.priceEur,
            attributeCategory: 'pricing',
            attributeName: 'priceEur',
            unit: 'paket',
        })),
    ].flatMap((entry) =>
        typeof entry.name === 'string' &&
        entry.name.trim().length > 0 &&
        typeof entry.price === 'number' &&
        Number.isFinite(entry.price) &&
        (entry.unit === plantingUnit
            ? isPlantingPrice(entry.price)
            : entry.price >= 0)
            ? [
                  {
                      ...entry,
                      name: entry.name,
                      price: entry.price,
                      key: `${entry.entityTypeName}:${'packageCode' in entry ? entry.packageCode : entry.entityId}`,
                  },
              ]
            : [],
    );
    const pageEntries = entries
        .filter(
            (entry) =>
                afterKey === undefined || entry.key.localeCompare(afterKey) > 0,
        )
        .sort((left, right) => left.key.localeCompare(right.key))
        .slice(0, limit);
    const requests = pageEntries.map((entry) => ({
        ...entry,
        currentPrice: entry.price,
    }));
    const items = pageEntries.map((entry) => ({
        key: entry.key,
        entityId: entry.entityId,
        entityTypeName: entry.entityTypeName,
        name: entry.name,
        price: entry.price,
        currency: 'EUR',
        unit: entry.unit,
        available: entry.price > 0 && (!('inStore' in entry) || entry.inStore),
        specialSale: '',
    }));
    return { requests, items };
}

export async function getPublicPriceCatalog(options: CatalogOptions = {}) {
    const { requests, items } = await getCatalogEntries(options);
    const anchors = await getEntityAnchorPrices(requests, serviceAnchorDate);
    return items.map((item) => ({
        ...item,
        anchorPrice: anchors[item.key] ?? null,
    }));
}

export async function getPublicServicePriceList() {
    const { requests, items } = await getCatalogEntries({});
    const bases = await getServiceBasePrices(requests);
    return items.map((item) => ({
        ...item,
        basePrice: bases[item.key] ?? null,
    }));
}
