import authRoutes from '../../../_handlers/authRoutes';

export const maxDuration = 300;

export const GET = authRoutes.getFacebookCallback.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
