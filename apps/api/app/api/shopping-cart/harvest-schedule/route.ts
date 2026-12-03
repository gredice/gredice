import shoppingCartRoutes from '../../_handlers/shoppingCartRoutes';

export const maxDuration = 300;

export const GET = shoppingCartRoutes.getHarvestSchedule.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
