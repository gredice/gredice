import { withApiParams } from '../../../../lib/http/apiRoute';
import notificationsRoutes from '../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const GET = notificationsRoutes.getPushStatus.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';

export const PATCH = withApiParams(notificationsRoutes.patchById.handler, {
    id: 'push-status',
});
