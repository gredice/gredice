import { getFeaturedPublicGardenSummaries } from '@gredice/storage';
import { featuredPublicGardenSummariesRoute } from '../../../../../../lib/garden/featuredPublicGardenSummariesRoute';
import { optimizedFeaturedSummariesBenchmark } from '../../../../../../lib/garden/featuredSummariesBenchmark';
import { apiOptions } from '../../../../../../lib/http/apiRoute';

export const dynamic = 'force-dynamic';

const readSummaries = featuredPublicGardenSummariesRoute(
    getFeaturedPublicGardenSummaries,
).handler;
export async function GET(request: Request) {
    return (
        (await optimizedFeaturedSummariesBenchmark(request)) ??
        readSummaries(request)
    );
}
export const OPTIONS = apiOptions;
