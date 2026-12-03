import { getFeaturedPublicGardens } from '@gredice/storage';
import { featuredPublicGardensRoute } from '../../../../../lib/garden/featuredPublicGardensRoute';
import { apiOptions } from '../../../../../lib/http/apiRoute';

export const dynamic = 'force-dynamic';

export const GET = featuredPublicGardensRoute(getFeaturedPublicGardens).handler;
export const OPTIONS = apiOptions;
