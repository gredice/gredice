import {
    getEntitiesCount,
    getPlantPlaceEventsCount,
    getPublicPlantStatisticsCounts,
    grediceCached,
    grediceCacheKeys,
} from '@gredice/storage';
import { isLegacyPlantStatisticsBenchmark } from '../../../../lib/data/plantStatisticsBenchmark';
import { publicSecurity } from '../../../../lib/docs/security';
import { describeRoute } from '../../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../../lib/http/apiRoute';

const route = defineApiRoute();

const app = {
    getPlants: route(
        '/plants',
        describeRoute({
            description: 'Get plants statistics',
            security: publicSecurity,
            responses: {
                200: {
                    description: 'Successful response',
                },
            },
        }),
        async (context) => {
            try {
                const benchmark = isLegacyPlantStatisticsBenchmark(
                    context.req.raw,
                );
                let hit = true;
                const [plantsCount, plantSortsCount, plantPlaceCount] =
                    await grediceCached(
                        grediceCacheKeys.publicPlantStatistics,
                        () => {
                            hit = false;
                            return benchmark
                                ? Promise.all([
                                      getEntitiesCount('plant', 'published'),
                                      getEntitiesCount(
                                          'plantSort',
                                          'published',
                                      ),
                                      getPlantPlaceEventsCount(),
                                  ])
                                : getPublicPlantStatisticsCounts();
                        },
                        45 * 60,
                    );

                context.header(
                    'Cache-Control',
                    'public, max-age=0, must-revalidate',
                );
                if (!benchmark) {
                    context.header(
                        'Server-Timing',
                        `plant-statistics;desc=TypeScript${hit ? 'Hit' : 'Miss'}`,
                    );
                }
                return context.json({
                    totalPlants: plantsCount,
                    totalPlantSorts: plantSortsCount,
                    totalPlantedPlants: plantPlaceCount,
                });
            } catch (error) {
                console.error('Error fetching plant statistics:', error);
                return context.json(
                    { error: 'Failed to fetch plant statistics' },
                    { status: 500 },
                );
            }
        },
    ),
};

export default app;
