import usersRoutes from '../../_handlers/usersRoutes';

export const maxDuration = 300;

export const PATCH = usersRoutes.patchByUserId.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
