import accountBillingRoutes from '../../../../../_handlers/accountBillingRoutes';

export const maxDuration = 300;

export const GET = accountBillingRoutes.getInvoicesByInvoiceId.handler;
export { apiOptions as OPTIONS } from '../../../../../../../lib/http/apiRoute';
