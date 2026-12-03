import deliveryRoutes from '../../_handlers/deliveryRoutes';

export const maxDuration = 300;

export const GET = deliveryRoutes.getAddresses.handler;
export const POST = deliveryRoutes.postAddresses.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
