import gardensRoutes from '../../../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const PATCH =
    gardensRoutes.patchByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndex
        .handler;
export const DELETE =
    gardensRoutes.deleteByGardenIdRaisedBedsByRaisedBedIdFieldsByPositionIndex
        .handler;
export { apiOptions as OPTIONS } from '../../../../../../../../lib/http/apiRoute';
