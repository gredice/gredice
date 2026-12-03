import directoriesRoutes from '../../_handlers/directoriesRoutes';

export const maxDuration = 300;

export const GET = directoriesRoutes.getSearch.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
