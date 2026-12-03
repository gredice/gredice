import gardenPackPlacementRoutes from '../../../../../../../../_handlers/gardenPackPlacementRoutes';

export const maxDuration = 300;

export const POST =
    gardenPackPlacementRoutes.postByPurchaseIdUnitsByLineIdByUnitOrdinalPlace
        .handler;
export { apiOptions as OPTIONS } from '../../../../../../../../../../lib/http/apiRoute';
