import {
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import type { Route } from 'next';
import { PublicDirectoryPaths } from '../../../../packages/directory-types/src/publicUrls.ts';
import {
    getOperationPriceAvailability,
    type OperationPriceAvailability,
} from '../../lib/operationPricing.ts';

type EntityId = number | string;

type PerPlantPrice = {
    store?: { availableInStore?: boolean | null } | null;
    prices?: {
        perPlant?: number | null;
    } | null;
};

type PerOperationPrice = {
    prices?: {
        perOperation?: number | null;
    } | null;
};

type PricedPerPlant<T extends PerPlantPrice> = T & {
    prices: {
        perPlant: number;
    };
};

type PricedPerOperation<T extends PerOperationPrice> = T & {
    prices: {
        perOperation: number;
    };
};

type NamedPlant = PerPlantPrice & {
    id: EntityId;
    slug?: string | null;
    information: {
        name: string;
    };
};

type NamedPlantSort = PerPlantPrice & {
    id: EntityId;
    slug?: string | null;
    information: {
        name: string;
        plant?: {
            id?: EntityId | null;
            slug?: string | null;
            information?: {
                name?: string | null;
            } | null;
        } | null;
    };
};

type NamedOperation = PerOperationPrice & {
    id: EntityId;
    slug?: string | null;
    attributes?: {
        application?: string;
        internal?: boolean;
        stage?: {
            information?: {
                label?: string | null;
            } | null;
        } | null;
    } | null;
    information: {
        label: string;
    };
};

type DeliveryLocation = {
    id: EntityId;
    information: {
        label: string;
    };
};

export type PlantPricingRow<
    TPlant extends NamedPlant = NamedPlant,
    TPlantSort extends NamedPlantSort = NamedPlantSort,
> =
    | {
          id: string;
          kind: 'plant';
          label: string;
          href: Route;
          entityId: EntityId;
          price: number;
          availableInStore: boolean;
          plant: TPlant;
      }
    | {
          id: string;
          kind: 'sort';
          label: string;
          parentLabel: string;
          href: Route;
          entityId: EntityId;
          price: number;
          availableInStore: boolean;
          plantSort: TPlantSort;
      };

export type OperationPricingRow<
    TOperation extends NamedOperation = NamedOperation,
> = {
    id: string;
    label: string;
    href: Route;
    entityId: EntityId;
    price: number;
    availability: OperationPriceAvailability;
    stageLabel: string;
    operation: TOperation;
};

export type DeliveryPricingRow = {
    id: string;
    label: string;
    href: Route;
    entityId: EntityId;
    zoneRadius: number;
    pricePerKilometer: number;
};

function hasPerPlantPrice<T extends PerPlantPrice>(
    entity: T,
): entity is PricedPerPlant<T> {
    return (
        typeof entity.prices?.perPlant === 'number' &&
        Number.isFinite(entity.prices.perPlant) &&
        entity.prices.perPlant >= 0
    );
}

function hasPerOperationPrice<T extends PerOperationPrice>(
    entity: T,
): entity is PricedPerOperation<T> {
    return typeof entity.prices?.perOperation === 'number';
}

function comparePricingLabels(
    first: { label: string; parentLabel?: string },
    second: { label: string; parentLabel?: string },
) {
    return `${first.parentLabel ?? ''} ${first.label}`.localeCompare(
        `${second.parentLabel ?? ''} ${second.label}`,
        'hr-HR',
    );
}

export function getPlantSortParentName(sort: NamedPlantSort) {
    return sort.information.plant?.information?.name ?? 'Biljka';
}

function toRoute(path: string): Route {
    return path as Route;
}

export function buildPlantPricingRows<
    TPlant extends NamedPlant,
    TPlantSort extends NamedPlantSort,
>(
    plants: ReadonlyArray<TPlant>,
    plantSorts: ReadonlyArray<TPlantSort>,
): PlantPricingRow<TPlant, TPlantSort>[] {
    const plantsById = new Map(plants.map((plant) => [plant.id, plant]));

    const plantRows = plants.filter(hasPerPlantPrice).map(
        (plant): PlantPricingRow<TPlant, TPlantSort> => ({
            id: `plant-${plant.id}`,
            kind: 'plant',
            label: plant.information.name,
            href: toRoute(PublicDirectoryPaths.Plant(plant.information.name)),
            entityId: plant.id,
            price: plant.prices.perPlant,
            availableInStore: plant.store?.availableInStore !== false,
            plant,
        }),
    );

    const sortRows = plantSorts
        .filter(hasPerPlantPrice)
        .map((sort): PlantPricingRow<TPlant, TPlantSort> => {
            const parentPlantId = sort.information.plant?.id;
            const parentPlant =
                parentPlantId === undefined || parentPlantId === null
                    ? undefined
                    : plantsById.get(parentPlantId);
            const parentLabel =
                parentPlant?.information.name ?? getPlantSortParentName(sort);

            return {
                id: `plant-sort-${sort.id}`,
                kind: 'sort',
                label: sort.information.name,
                parentLabel,
                href: toRoute(
                    PublicDirectoryPaths.PlantSort(
                        parentLabel,
                        sort.information.name,
                    ),
                ),
                entityId: sort.id,
                price: sort.prices.perPlant,
                availableInStore:
                    (sort.store?.availableInStore ??
                        parentPlant?.store?.availableInStore) !== false,
                plantSort: sort,
            };
        });

    return [...plantRows, ...sortRows].sort(comparePricingLabels);
}

export function buildOperationPricingRows<TOperation extends NamedOperation>(
    operations: ReadonlyArray<TOperation>,
): OperationPricingRow<TOperation>[] {
    return operations
        .filter(hasPerOperationPrice)
        .map((operation) => ({
            id: `operation-${operation.id}`,
            label: operation.information.label,
            href: toRoute(
                PublicDirectoryPaths.Operation(operation.information.label),
            ),
            entityId: operation.id,
            price: operation.prices.perOperation,
            availability: getOperationPriceAvailability(operation),
            stageLabel:
                operation.attributes?.stage?.information?.label ?? 'Radnja',
            operation,
        }))
        .sort((first, second) =>
            first.label.localeCompare(second.label, 'hr-HR'),
        );
}

export function buildDeliveryPricingRows(
    hqLocations: ReadonlyArray<DeliveryLocation>,
    deliveryHref: Route,
): DeliveryPricingRow[] {
    return hqLocations
        .map((location) => ({
            id: `delivery-${location.id}`,
            label: location.information.label,
            href: deliveryHref,
            entityId: location.id,
            // The address checker uses the Zagreb boundary and road distance from HQ.
            zoneRadius: maximumDeliveryDistanceKilometres,
            pricePerKilometer: deliveryPricePerKilometre,
        }))
        .sort((first, second) =>
            first.label.localeCompare(second.label, 'hr-HR'),
        );
}
