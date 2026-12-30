import accountDeletionRoutes from '../../_handlers/accountDeletionRoutes';

export const maxDuration = 300;

export const GET = accountDeletionRoutes.getDeleteRequest.handler;
export const POST = accountDeletionRoutes.postDeleteRequest.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
