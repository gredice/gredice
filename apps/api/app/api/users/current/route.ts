import { withApiParams } from '../../../../lib/http/apiRoute';
import usersRoutes from '../../_handlers/usersRoutes';

export const maxDuration = 300;

export const GET = usersRoutes.getCurrent.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';

export const PATCH = withApiParams(usersRoutes.patchByUserId.handler, {
    userId: 'current',
});
