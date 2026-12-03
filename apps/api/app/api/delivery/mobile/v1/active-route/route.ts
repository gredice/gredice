import deliveryMobileRoutes from '../../../../_handlers/deliveryMobileRoutes';

export const maxDuration = 300;

export const GET = deliveryMobileRoutes.getActiveRoute.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
