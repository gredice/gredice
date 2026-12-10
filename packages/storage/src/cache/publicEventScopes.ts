import { knownEventTypes } from '../repositories/events/knownEventTypes';

export const unrelatedToGarden = new Set<string>([
    ...Object.values(knownEventTypes.checkout),
    ...Object.values(knownEventTypes.delivery),
    ...Object.values(knownEventTypes.transactions),
    ...Object.values(knownEventTypes.invoices),
    ...Object.values(knownEventTypes.receipts),
    ...Object.values(knownEventTypes.payouts),
    ...Object.values(knownEventTypes.tutorialChecklist),
    ...Object.values(knownEventTypes.users),
    ...Object.values(knownEventTypes.accounts),
]);

export const checkoutAttemptEventPrefix = 'checkout.stripeAttempt.';
export const pricePublicationEvent = 'pricing.catalog.published';
export const plantPlacementEvent = knownEventTypes.raisedBedFields.plantPlace;
export const allPublicEventScopes = [
    'events:outlet',
    'events:price-list',
    'events:garden',
    'events:plant-placements',
] as const;

export function publicEventScopes(types: string[] | null) {
    if (!types) return allPublicEventScopes;
    const scopes = new Set<string>();
    for (const type of types) {
        if (type.startsWith(checkoutAttemptEventPrefix))
            scopes.add('events:outlet');
        else if (type === pricePublicationEvent)
            scopes.add('events:price-list');
        else if (!unrelatedToGarden.has(type)) scopes.add('events:garden');
        if (type === plantPlacementEvent) scopes.add('events:plant-placements');
    }
    return scopes;
}
