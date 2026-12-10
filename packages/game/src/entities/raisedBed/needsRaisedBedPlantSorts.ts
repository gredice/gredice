import type { ShoppingCartItemData } from '../../hooks/useShoppingCart';
import { isRaisedBedFieldOccupied } from '../../utils/raisedBedFields';

type GardenWithFieldPlantings = {
    id: number;
    raisedBeds: readonly {
        fields: ReadonlyArray<Parameters<typeof isRaisedBedFieldOccupied>[0]>;
        plantings?: unknown;
    }[];
};

type CartWithFieldItems = {
    items: ReadonlyArray<
        Pick<
            ShoppingCartItemData,
            'entityTypeName' | 'gardenId' | 'raisedBedId' | 'positionIndex'
        >
    >;
};

export function needsRaisedBedPlantSorts(
    garden: GardenWithFieldPlantings | null | undefined,
    cart: CartWithFieldItems | null | undefined,
) {
    if (!garden) return false;
    return (
        garden.raisedBeds.some((bed) => {
            if (bed.fields.some(isRaisedBedFieldOccupied)) return true;
            return Array.isArray(bed.plantings) && bed.plantings.length > 0;
        }) ||
        Boolean(
            cart?.items.some(
                (item) =>
                    item.gardenId === garden.id &&
                    item.raisedBedId != null &&
                    item.entityTypeName === 'plantSort' &&
                    typeof item.positionIndex === 'number',
            ),
        )
    );
}
