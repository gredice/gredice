import gardensRoutes from '../../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const POST =
    gardensRoutes.postByGardenIdRaisedBedsByRaisedBedIdAbandon.handler;
export { apiOptions as OPTIONS } from '../../../../../../../lib/http/apiRoute';
