import newsletterRoutes from '../../_handlers/newsletterRoutes';

export const maxDuration = 300;

export const POST = newsletterRoutes.postSubscribe.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
