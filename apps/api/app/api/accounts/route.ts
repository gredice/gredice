import accountDeletionRoutes from '../_handlers/accountDeletionRoutes';

export const maxDuration = 300;

export const DELETE = accountDeletionRoutes.deleteRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
