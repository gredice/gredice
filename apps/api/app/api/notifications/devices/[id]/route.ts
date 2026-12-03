import notificationsRoutes from '../../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const PATCH = notificationsRoutes.patchDevicesById.handler;
export const DELETE = notificationsRoutes.deleteDevicesById.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
