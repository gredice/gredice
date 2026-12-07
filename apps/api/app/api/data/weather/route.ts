import weatherRoutes from '../../_handlers/data/weatherRoutes';

export const GET = weatherRoutes.getRoot.handler;
export const HEAD = weatherRoutes.getRoot.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
