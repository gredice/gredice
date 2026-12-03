import directoriesRoutes from '../../../_handlers/directoriesRoutes';

export const maxDuration = 300;

export const POST =
    directoriesRoutes.postCommunityEditsEntitySuggestions.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
