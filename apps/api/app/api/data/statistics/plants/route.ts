import {
    readOptimizedPlantStatistics,
    usePlantStatisticsBenchmark,
} from '../../../../../lib/data/plantStatisticsBenchmark';
import statisticsRoutes from '../../../_handlers/data/statisticsRoutes';

export const maxDuration = 300;

export function GET(request: Request) {
    return usePlantStatisticsBenchmark(request)
        ? readOptimizedPlantStatistics(request)
        : statisticsRoutes.getPlants.handler(request);
}
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
