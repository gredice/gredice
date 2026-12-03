import aiSuncokretRoutes from '../../../_handlers/aiSuncokretRoutes';

export const maxDuration = 300;

export const GET = aiSuncokretRoutes.getStatus.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
