import notificationsRoutes from '../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const GET = notificationsRoutes.getRoot.handler;
export const PUT = notificationsRoutes.putRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
