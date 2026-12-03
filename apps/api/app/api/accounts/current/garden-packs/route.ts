import gardenPacksRoutes from '../../../_handlers/gardenPacksRoutes';

export const maxDuration = 300;

export const GET = gardenPacksRoutes.getRoot.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
