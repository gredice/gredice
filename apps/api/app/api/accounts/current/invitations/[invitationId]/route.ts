import accountsRoutes from '../../../../_handlers/accountsRoutes';

export const maxDuration = 300;

export const DELETE =
    accountsRoutes.deleteCurrentInvitationsByInvitationId.handler;
export { apiOptions as OPTIONS } from '../../../../../../lib/http/apiRoute';
