import gardenPackLifecycleRoutes from '../../../../../../../../_handlers/gardenPackLifecycleRoutes';

export const maxDuration = 300;

export const POST =
    gardenPackLifecycleRoutes.postByPurchaseIdUnitsByLineIdByUnitOrdinalRetrieve
        .handler;
export { apiOptions as OPTIONS } from '../../../../../../../../../../lib/http/apiRoute';
