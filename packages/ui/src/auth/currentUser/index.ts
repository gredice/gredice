export type AuthCurrentUserBase = {
    id: string;
};

export type AuthCurrentUser = {
    isLogginedIn: boolean;
    claimsUnavailable?: boolean;
    userId?: string;
    user?: AuthCurrentUserBase;
};

export const authCurrentUserQueryKeys = ['users', 'current'];
