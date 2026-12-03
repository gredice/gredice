import favoritesRoutes from '../_handlers/favoritesRoutes';

export const maxDuration = 300;

export const GET = favoritesRoutes.getRoot.handler;
export const PUT = favoritesRoutes.putRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
