import statisticsRoutes from '../../../_handlers/data/statisticsRoutes';

export const maxDuration = 300;

export const GET = statisticsRoutes.getPlants.handler;
export const HEAD = statisticsRoutes.getPlants.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
