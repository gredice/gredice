import pricingRoutes from '../_handlers/pricingRoutes';

export const maxDuration = 300;

export const GET = pricingRoutes.getRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
