import gardenPackCatalogueRoutes from '../../../_handlers/gardenPackCatalogueRoutes';

export const maxDuration = 300;

export const GET = gardenPackCatalogueRoutes.getRoot.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
