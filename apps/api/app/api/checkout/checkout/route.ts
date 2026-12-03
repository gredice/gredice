import checkoutRoutes from '../../_handlers/checkoutRoutes';

export const maxDuration = 300;

export const POST = checkoutRoutes.postCheckout.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
