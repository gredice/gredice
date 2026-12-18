import { getPublicPlantStatisticsCounts } from '../repositories/entitiesRepo';
import type { WarmPublicContent } from './publicContentWarmup';

export async function warmPublicPlantStatistics(warm: WarmPublicContent) {
    try {
        await warm('statistics:plants:v1', getPublicPlantStatisticsCounts, [
            'entities',
            'entity_types',
            'events:plant-placements',
        ]);
    } catch {
        // A failed aggregate must not prevent the remaining content warmers.
        console.warn('Failed to warm the public plant statistics cache');
    }
}
