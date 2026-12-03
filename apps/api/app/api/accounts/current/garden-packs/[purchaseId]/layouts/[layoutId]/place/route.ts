import gardenPackGroupPlacementRoutes from '../../../../../../../_handlers/gardenPackGroupPlacementRoutes';

export const maxDuration = 300;

export const POST =
    gardenPackGroupPlacementRoutes.postByPurchaseIdLayoutsByLayoutIdPlace
        .handler;
export { apiOptions as OPTIONS } from '../../../../../../../../../lib/http/apiRoute';
