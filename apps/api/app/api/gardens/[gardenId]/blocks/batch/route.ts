import { withApiParams } from '../../../../../../lib/http/apiRoute';
import gardenBlockBatchPurchaseRoutes from '../../../../_handlers/gardenBlockBatchPurchaseRoutes';
import gardensRoutes from '../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const POST =
    gardenBlockBatchPurchaseRoutes.postByGardenIdBlocksBatch.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';

export const PUT = withApiParams(
    gardensRoutes.putByGardenIdBlocksByBlockId.handler,
    { blockId: 'batch' },
);

export const DELETE = withApiParams(
    gardensRoutes.deleteByGardenIdBlocksByBlockId.handler,
    { blockId: 'batch' },
);
