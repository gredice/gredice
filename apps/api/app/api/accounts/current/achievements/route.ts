import accountsRoutes from '../../../_handlers/accountsRoutes';

export const maxDuration = 300;

export const GET = accountsRoutes.getCurrentAchievements.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
