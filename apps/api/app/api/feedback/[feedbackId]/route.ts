import feedbackRoutes from '../../_handlers/feedbackRoutes';

export const maxDuration = 300;

export const PATCH = feedbackRoutes.patchByFeedbackId.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
