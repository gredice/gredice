import gardensRoutes from '../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const GET = gardensRoutes.getByGardenId.handler;
export const PATCH = gardensRoutes.patchByGardenId.handler;
export const DELETE = gardensRoutes.deleteByGardenId.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
