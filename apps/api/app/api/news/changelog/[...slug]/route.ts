import newsRoutes from '../../../_handlers/newsRoutes';

export const maxDuration = 300;

export const GET = newsRoutes.getChangelogBySlug.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
