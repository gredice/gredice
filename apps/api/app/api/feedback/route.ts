import feedbackRoutes from '../_handlers/feedbackRoutes';

export const maxDuration = 300;

export const GET = feedbackRoutes.getRoot.handler;
export const POST = feedbackRoutes.postRoot.handler;
export { apiOptions as OPTIONS } from '../../../lib/http/apiRoute';
