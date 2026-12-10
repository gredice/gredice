import type { ShoppingCartItemData } from '../../hooks/useShoppingCart';
import { isRaisedBedFieldOccupied } from '../../utils/raisedBedFields';

type GardenWithFieldPlantings = {
    id: number;
    raisedBeds: readonly {
        id: number;
        fields: ReadonlyArray<Parameters<typeof isRaisedBedFieldOccupied>[0]>;
        plantings?: unknown;
    }[];
};

type CartWithFieldItems = {
    items: ReadonlyArray<
        Pick<
            ShoppingCartItemData,
            | 'entityId'
            | 'entityTypeName'
            | 'gardenId'
            | 'raisedBedId'
            | 'positionIndex'
        >
    >;
};

export function raisedBedPlantSortIds(
    garden: GardenWithFieldPlantings | null | undefined,
    cart: CartWithFieldItems | null | undefined,
) {
    const ids = new Set<number>();
    if (!garden) return [];
    for (const bed of garden.raisedBeds) {
        for (const field of bed.fields) {
            if (
                isRaisedBedFieldOccupied(field) &&
                typeof field?.plantSortId === 'number'
            ) {
                ids.add(field.plantSortId);
            }
        }
        if (Array.isArray(bed.plantings)) {
            for (const planting of bed.plantings) {
                if (
                    planting?.isActive === true &&
                    planting.configurationSource === 'selected' &&
                    typeof planting.plantSortId === 'number'
                )
                    ids.add(planting.plantSortId);
            }
        }
    }
    for (const item of cart?.items ?? []) {
        if (
            item.gardenId === garden.id &&
            garden.raisedBeds.some((bed) => bed.id === item.raisedBedId) &&
            item.entityTypeName === 'plantSort' &&
            typeof item.positionIndex === 'number'
        ) {
            ids.add(Number(item.entityId));
        }
    }
    return [...ids];
}
