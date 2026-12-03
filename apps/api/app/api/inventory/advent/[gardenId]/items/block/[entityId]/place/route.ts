import inventoryRoutes from '../../../../../../../_handlers/inventoryRoutes';

export const maxDuration = 300;

export const POST =
    inventoryRoutes.postAdventByGardenIdItemsBlockByEntityIdPlace.handler;
export { apiOptions as OPTIONS } from '../../../../../../../../../lib/http/apiRoute';
