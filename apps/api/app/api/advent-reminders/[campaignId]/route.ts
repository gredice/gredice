import adventReminderRoutes from '../../_handlers/adventReminderRoutes';

export const maxDuration = 300;

export const GET = adventReminderRoutes.getByCampaignId.handler;
export const PUT = adventReminderRoutes.putByCampaignId.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
