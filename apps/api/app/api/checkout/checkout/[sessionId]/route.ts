import checkoutRoutes from '../../../_handlers/checkoutRoutes';

export const maxDuration = 300;

export const DELETE = checkoutRoutes.deleteCheckoutBySessionId.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
