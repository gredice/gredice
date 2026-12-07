import { getFeaturedPublicGardenSummaries } from '@gredice/storage';
import { featuredPublicGardenSummariesRoute } from '../../../../../../lib/garden/featuredPublicGardenSummariesRoute';
import { apiOptions } from '../../../../../../lib/http/apiRoute';

export const dynamic = 'force-dynamic';

const readSummaries = featuredPublicGardenSummariesRoute(
    getFeaturedPublicGardenSummaries,
).handler;
export const GET = readSummaries;
export const HEAD = readSummaries;
export const OPTIONS = apiOptions;
