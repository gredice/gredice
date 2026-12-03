import accountBillingRoutes from '../../../../../../_handlers/accountBillingRoutes';

export const maxDuration = 300;

export const GET = accountBillingRoutes.getInvoicesByInvoiceIdDocument.handler;
export { apiOptions as OPTIONS } from '../../../../../../../../lib/http/apiRoute';
