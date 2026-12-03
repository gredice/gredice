import deliveryRoutes from '../../../_handlers/deliveryRoutes';

export const maxDuration = 300;

export const PATCH = deliveryRoutes.patchAddressesById.handler;
export const DELETE = deliveryRoutes.deleteAddressesById.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
