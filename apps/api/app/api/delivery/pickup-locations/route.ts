import deliveryRoutes from '../../_handlers/deliveryRoutes';

export const maxDuration = 300;

export const GET = deliveryRoutes.getPickupLocations.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
