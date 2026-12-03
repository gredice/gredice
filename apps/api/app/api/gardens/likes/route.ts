import { withApiParams } from '../../../../lib/http/apiRoute';
import gardensRoutes from '../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const GET = gardensRoutes.getLikes.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';

export const PATCH = withApiParams(gardensRoutes.patchByGardenId.handler, {
    gardenId: 'likes',
});

export const DELETE = withApiParams(gardensRoutes.deleteByGardenId.handler, {
    gardenId: 'likes',
});
