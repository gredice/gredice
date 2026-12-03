import accountsRoutes from '../../_handlers/accountsRoutes';

export const maxDuration = 300;

export const GET = accountsRoutes.getCurrent.handler;
export const PATCH = accountsRoutes.patchCurrent.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
