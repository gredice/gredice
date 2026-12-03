import gardensRoutes from '../../../../../../../_handlers/gardensRoutes';

export const maxDuration = 300;

export const GET =
    gardensRoutes
        .getByGardenIdRaisedBedsByRaisedBedIdPlantingsByPlantingIdDiaryEntries
        .handler;
export { apiOptions as OPTIONS } from '../../../../../../../../../lib/http/apiRoute';
