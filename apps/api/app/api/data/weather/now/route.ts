import weatherRoutes from '../../../_handlers/data/weatherRoutes';

export const maxDuration = 300;

export const GET = weatherRoutes.getNow.handler;
export const HEAD = weatherRoutes.getNow.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
