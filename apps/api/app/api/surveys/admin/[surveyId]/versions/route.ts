import surveysRoutes from '../../../../_handlers/surveysRoutes';

export const maxDuration = 300;

export const POST = surveysRoutes.postAdminBySurveyIdVersions.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
