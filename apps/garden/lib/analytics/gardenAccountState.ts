import {
    type AuthCurrentUser,
    authCurrentUserQueryKeys,
} from '@gredice/ui/auth/currentUser';
import type { QueryClient } from '@tanstack/react-query';

export function gardenAccountState(queryClient: QueryClient) {
    const claims = queryClient.getQueryState<AuthCurrentUser>(
        authCurrentUserQueryKeys,
    );
    if (
        claims?.status !== 'success' ||
        claims.isInvalidated ||
        claims.data?.claimsUnavailable ||
        !claims.data
    ) {
        return 'unknown';
    }
    if (!claims.data.isLogginedIn) {
        return 'signed_out';
    }
    const user = claims.data.user;
    if (
        !user ||
        !('isTemporary' in user) ||
        typeof user.isTemporary !== 'boolean'
    ) {
        return 'unknown';
    }
    return user.isTemporary ? 'temporary' : 'registered';
}
