import { withApiParams } from '../../../../../../lib/http/apiRoute';
import gardenPacksRoutes from '../../../../_handlers/gardenPacksRoutes';

export const maxDuration = 300;

export const POST = gardenPacksRoutes.postPurchase.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';

export const GET = withApiParams(gardenPacksRoutes.getByPurchaseId.handler, {
    purchaseId: 'purchase',
});
