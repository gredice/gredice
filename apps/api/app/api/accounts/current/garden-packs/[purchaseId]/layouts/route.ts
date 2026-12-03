import gardenPackGroupPlacementRoutes from '../../../../../_handlers/gardenPackGroupPlacementRoutes';

export const maxDuration = 300;

export const GET =
    gardenPackGroupPlacementRoutes.getByPurchaseIdLayouts.handler;
export { apiOptions as OPTIONS } from '../../../../../../../lib/http/apiRoute';
