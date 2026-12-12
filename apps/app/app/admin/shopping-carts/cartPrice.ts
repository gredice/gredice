import type { EntityStandardized } from '../../../lib/@types/EntityStandardized';

export function cartUnitPrice(
    entity: EntityStandardized | undefined,
    currency: string,
) {
    if (currency === 'inventory') return 0;
    const base =
        entity?.prices?.perPlant ||
        entity?.prices?.perOperation ||
        entity?.information?.plant?.prices?.perPlant;
    if (base == null) return undefined;
    return currency === 'sunflower' ? base * 1000 : base;
}
