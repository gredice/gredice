import gardensRoutes from '../../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const GET =
    gardensRoutes.getByGardenIdBlocksByBlockIdOpenGiftBox.handler;
export const POST =
    gardensRoutes.postByGardenIdBlocksByBlockIdOpenGiftBox.handler;
export { apiOptions as OPTIONS } from '../../../../../../../lib/http/apiRoute';
