import {
    getEntitiesCount,
    getPlantPlaceEventsCount,
    grediceCached,
    grediceCacheKeys,
} from '@gredice/storage';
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
                // Get counts for published plants, plant sorts, and planted plants
                const [plantsCount, plantSortsCount, plantPlaceCount] =
                    await grediceCached(
                        grediceCacheKeys.publicPlantStatistics,
                        () =>
                            Promise.all([
                                getEntitiesCount('plant', 'published'),
                                getEntitiesCount('plantSort', 'published'),
                                getPlantPlaceEventsCount(),
                            ]),
                        45 * 60,
                    );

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
