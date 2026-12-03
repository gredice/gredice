import usersRoutes from '../../../../_handlers/usersRoutes';

export const maxDuration = 300;

export const GET = usersRoutes.getPublicByPublicIdProfile.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
