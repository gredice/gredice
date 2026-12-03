import { withApiParams } from '../../../../../lib/http/apiRoute';
import notificationsRoutes from '../../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const POST = notificationsRoutes.postCampaignsPreview.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';

export const GET = withApiParams(notificationsRoutes.getCampaignsById.handler, {
    id: 'preview',
});
