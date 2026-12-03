import { getFeaturedPublicGardenSummaries } from '@gredice/storage';
import { featuredPublicGardenSummariesRoute } from '../../../../../../lib/garden/featuredPublicGardenSummariesRoute';
import { apiOptions } from '../../../../../../lib/http/apiRoute';

export const dynamic = 'force-dynamic';

export const GET = featuredPublicGardenSummariesRoute(
    getFeaturedPublicGardenSummaries,
).handler;
export const OPTIONS = apiOptions;
