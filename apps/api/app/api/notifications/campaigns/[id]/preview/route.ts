import notificationsRoutes from '../../../../_handlers/notificationsRoutes';

export const maxDuration = 300;

export const POST = notificationsRoutes.postCampaignsByIdPreview.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
