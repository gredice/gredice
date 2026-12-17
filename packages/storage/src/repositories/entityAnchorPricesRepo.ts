import 'server-only';
import type { AnchorPrice } from '@gredice/js/pricing';
import { publicReadCached } from '../cache/publicReadCache';
import {
    anchorDateCutoff,
    resolveEntityAnchorPrice,
    resolveServiceBasePrice,
} from '../helpers/entityAnchorPrice';
import type { EntityPriceHistoryRequest } from './entityPriceHistoryRepo';
import { indexPriceInputs, readPriceInputs } from './entityPriceInputs';

export async function getEntityAnchorPrices(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    date: string,
    now = new Date(),
) {
    anchorDateCutoff(date);
    return getEntityReferencePrices(requests, now, (history) =>
        resolveEntityAnchorPrice({ ...history, date }),
    );
}

export function getServiceBasePrices(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    now = new Date(),
) {
    return getEntityReferencePrices(requests, now, resolveServiceBasePrice);
}

async function getEntityReferencePrices(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    now: Date,
    resolvePrice: typeof resolveServiceBasePrice,
): Promise<Record<string, AnchorPrice | null>> {
    if (requests.length === 0) return {};
    const end = new Date(now);
    end.setUTCHours(24, 0, 0, 0);
    const inputs = await publicReadCached(
        `anchor-price-inputs:${JSON.stringify(requests)}:${end.toISOString()}`,
        () => readPriceInputs(requests, end),
        [
            'entities',
            'entity_types',
            'attribute_definitions',
            'attribute_values',
            'entity_revisions',
        ],
    );

    const forRequest = indexPriceInputs(inputs);
    return Object.fromEntries(
        requests.map((request) => {
            const history = forRequest(request).referenceAt(now);
            return [request.key, history ? resolvePrice(history) : null];
        }),
    );
}
