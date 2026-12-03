import gardensRoutes from '../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const PUT = gardensRoutes.putByGardenIdBlocksByBlockId.handler;
export const DELETE = gardensRoutes.deleteByGardenIdBlocksByBlockId.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
