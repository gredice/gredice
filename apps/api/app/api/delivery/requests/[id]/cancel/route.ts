import deliveryRoutes from '../../../../_handlers/deliveryRoutes';

export const maxDuration = 300;

export const PATCH = deliveryRoutes.patchRequestsByIdCancel.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
