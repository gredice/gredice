import aiOperationNotesRoutes from '../../_handlers/aiOperationNotesRoutes';

export const maxDuration = 300;

export const POST = aiOperationNotesRoutes.postRoot.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
