import accountDeletionRoutes from '../../_handlers/accountDeletionRoutes';

export const maxDuration = 300;

export const POST = accountDeletionRoutes.postDeletePreview.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
