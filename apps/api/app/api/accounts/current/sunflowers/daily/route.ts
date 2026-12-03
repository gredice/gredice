import accountsRoutes from '../../../../_handlers/accountsRoutes';

export const maxDuration = 300;

export const GET = accountsRoutes.getCurrentSunflowersDaily.handler;
export const POST = accountsRoutes.postCurrentSunflowersDaily.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
