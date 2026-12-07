import weatherRoutes from '../../../../_handlers/data/weatherRoutes';

export const GET = weatherRoutes.getHistoryRange.handler;
export const HEAD = weatherRoutes.getHistoryRange.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
