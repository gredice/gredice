import { withApiParams } from '../../../../../lib/http/apiRoute';
import surveysRoutes from '../../../_handlers/surveysRoutes';

export const maxDuration = 300;

export const POST = surveysRoutes.postAdminDefinitions.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';

export const GET = withApiParams(surveysRoutes.getAdminBySurveyId.handler, {
    surveyId: 'definitions',
});
