import accountsRoutes from '../../../_handlers/accountsRoutes';

export const maxDuration = 300;

export const GET = accountsRoutes.getCurrentUsers.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
