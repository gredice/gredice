import surveysRoutes from '../../../_handlers/surveysRoutes';

export const maxDuration = 300;

export const GET = surveysRoutes.getAssignmentsByAssignmentId.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
