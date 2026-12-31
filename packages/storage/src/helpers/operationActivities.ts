import type { EntityStandardized } from '../@types/EntityStandardized';

export function isWateringOperation(
    entity: EntityStandardized | null | undefined,
) {
    if (!entity) return false;

    // Check the main information for watering-related terms
    const name = entity.information?.name?.toLowerCase();

    if (name?.includes('watter') || name?.includes('water')) {
        return true;
    }

    return false;
}

// TODO: Add an attribute to the operation entity that determines whether the operation is a harvest operation
// instead of relying on name/label/stage matching
export function isHarvestOperation(
    entity: EntityStandardized | null | undefined,
) {
    if (!entity) return false;

    // Check the main information for harvest-related terms
    const name = entity.information?.name?.toLowerCase();

    // Check for specific harvest operation names
    if (
        name === 'harvestplant' ||
        name === 'harvestall' ||
        name === 'harvestmature' ||
        name === 'harvest50mature' ||
        name === 'harvest25mature'
    ) {
        return true;
    }

    return false;
}

export function isWeedingOperation(
    entity: EntityStandardized | null | undefined,
) {
    if (!entity) return false;
    // Not every weeding operation has the visual reward set.
    return (
        entity.attributes?.visualReward === 'weeding' ||
        (entity.information?.name?.toLowerCase().includes('weed') ?? false)
    );
}
