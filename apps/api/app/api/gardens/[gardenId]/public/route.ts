import gardensRoutes from '../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const GET = gardensRoutes.getByGardenIdPublic.handler;
export const HEAD = gardensRoutes.getByGardenIdPublic.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
