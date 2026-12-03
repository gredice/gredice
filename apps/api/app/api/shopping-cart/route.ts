import shoppingCartRoutes from '../_handlers/shoppingCartRoutes';

export const maxDuration = 300;

export const GET = shoppingCartRoutes.getRoot.handler;
export const POST = shoppingCartRoutes.postRoot.handler;
export const DELETE = shoppingCartRoutes.deleteRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
