import outletRoutes from '../../../_handlers/outletRoutes';

export const maxDuration = 300;

export const GET = outletRoutes.getOffersByOfferId.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
