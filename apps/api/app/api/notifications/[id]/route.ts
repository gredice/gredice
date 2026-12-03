import notificationsRoutes from '../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const PATCH = notificationsRoutes.patchById.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
