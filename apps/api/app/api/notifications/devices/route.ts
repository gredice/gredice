import { withApiParams } from '../../../../lib/http/apiRoute';
import notificationsRoutes from '../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const POST = notificationsRoutes.postDevices.handler;
export const GET = notificationsRoutes.getDevices.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';

export const PATCH = withApiParams(notificationsRoutes.patchById.handler, {
    id: 'devices',
});
