import 'server-only';
import { createHmac } from 'node:crypto';
import { initAuth, initRbac, isAccessTokenPayload } from '@gredice/auth';
import { getUser as storageGetUser } from '@gredice/storage';
import {
    deleteCookie,
    setCookie as setResponseCookie,
} from '../http/apiCookies';
import type { ApiContext } from '../http/apiRoute';
import {
    accessTokenExpiryMs,
    cookieDomain,
    sessionCookieName,
} from './sessionConfig';

export function jwtSecretFactory() {
    const signSecret = process.env.GREDICE_JWT_SIGN_SECRET;
    if (!signSecret) {
        throw new Error('Missing GREDICE_JWT_SIGN_SECRET');
    }
    return Buffer.from(signSecret, 'base64');
}

type User = {
    id: string;
    userName: string;
    accountIds: string[];
    isTemporary: boolean;
    role: string;
};

type AccountBoundJwtPayload = {
    sub: string;
    accountId: string;
};

async function getUser(id: string): Promise<User | null> {
    const user = await storageGetUser(id);
    if (!user) {
        return null;
    }

    return {
        id: user.id,
        userName: user.userName,
        accountIds: user.accounts.map((accountUsers) => accountUsers.accountId),
        isTemporary: user.isTemporary,
        role: user.role,
    };
}

export async function setCookie(
    context: ApiContext,
    value: Promise<string> | string,
) {
    setResponseCookie(context, sessionCookieName, await value, {
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
        domain: cookieDomain,
        expires: new Date(Date.now() + accessTokenExpiryMs),
    });
}

export async function clearCookie(context: ApiContext) {
    deleteCookie(context, sessionCookieName, {
        domain: cookieDomain,
    });
}

const rbac = initRbac(
    initAuth({
        security: {
            expiry: accessTokenExpiryMs,
        },
        jwt: {
            namespace: 'gredice',
            issuer: 'api',
            audience: 'web',
            jwtSecretFactory,
        },
        cookie: {
            name: sessionCookieName,
        },
        getUser,
    }),
);

export const { withAuth, verifyJwt, verifyAccessJwt, auth } = rbac;

type AccountEmailPurpose = 'email_verify' | 'password_reset';

export function createAccountEmailJwt(
    userId: string,
    email: string,
    tokenUse: AccountEmailPurpose,
) {
    return rbac.createJwtWithClaims(userId, { email, tokenUse }, '1h');
}

export async function verifyAccountEmailJwt(
    token: string,
    purpose: AccountEmailPurpose,
) {
    const { result } = await verifyJwt(token);
    const claims = result?.payload;
    // Old links used an email as the entire subject. They cannot establish
    // ownership after address reuse, so require a fresh link.
    if (
        claims?.tokenUse !== purpose ||
        typeof claims.sub !== 'string' ||
        !claims.sub ||
        typeof claims.email !== 'string' ||
        !claims.email ||
        typeof claims.exp !== 'number'
    ) {
        return null;
    }
    return { userId: claims.sub, email: claims.email };
}

export function createOAuthStateJwt(userId: string) {
    return rbac.createJwtWithClaims(userId, { tokenUse: 'oauth_state' }, '10m');
}

export function createMcpAccessJwt(userId: string) {
    // MCP selects and authorizes the account from x-gredice-account-id.
    return rbac.createJwt(userId, '72h');
}

export const mcpReadScope = 'mcp:read';
const mcpExternalAudience = { audience: 'mcp' };
const mcpExternalTokenUse = 'mcp_external';

export function createMcpReadJwt(
    userId: string,
    accountId: string,
    expiresAt: Date,
) {
    return rbac.createJwtWithClaims(
        userId,
        { accountId, scope: mcpReadScope, tokenUse: mcpExternalTokenUse },
        expiresAt,
        mcpExternalAudience,
    );
}

export async function verifyMcpReadJwt(token: string) {
    const { result } = await verifyJwt(token, mcpExternalAudience);
    const payload = result?.payload;
    if (
        typeof payload?.sub !== 'string' ||
        !payload.sub ||
        typeof payload.accountId !== 'string' ||
        !payload.accountId ||
        typeof payload.exp !== 'number' ||
        payload.scope !== mcpReadScope ||
        payload.tokenUse !== mcpExternalTokenUse
    ) {
        return null;
    }
    return { userId: payload.sub, accountId: payload.accountId };
}

export async function verifyOAuthStateJwt(token: string) {
    const verified = await verifyJwt(token);
    const payload = verified.result?.payload;
    if (
        payload &&
        payload.tokenUse !== 'oauth_state' &&
        !(payload.tokenUse === undefined && isAccessTokenPayload(payload))
    ) {
        return { error: new Error('Unauthorized: Invalid OAuth state token') };
    }
    return verified;
}

export function createDeliveryMobileAccessJwt(input: {
    userId: string;
    accountId: string;
    scope: string;
    expiresInMs: number;
}) {
    return rbac.createJwtWithClaims(
        input.userId,
        {
            account_id: input.accountId,
            scope: input.scope,
        },
        input.expiresInMs,
        { audience: 'delivery-android' },
    );
}

type CreateJwtExpiration = Parameters<typeof rbac.createJwt>[1];
type CreateJwtOverride = Parameters<typeof rbac.createJwt>[2];
type AccountBoundJwtExpiration = '72h' | number | Date;

function isAccountBoundJwtPayload(
    value: string | AccountBoundJwtPayload,
): value is AccountBoundJwtPayload {
    return typeof value !== 'string';
}

function resolveAccountBoundExpiration(
    expirationTime: CreateJwtExpiration | AccountBoundJwtExpiration | undefined,
): AccountBoundJwtExpiration {
    if (expirationTime === undefined || expirationTime === '72h') {
        return '72h';
    }

    if (typeof expirationTime === 'number' || expirationTime instanceof Date) {
        return expirationTime;
    }

    throw new Error('Unsupported account-bound JWT expiration.');
}

function resolveExpirationTime(
    expirationTime: AccountBoundJwtExpiration,
    issuedAt: number,
) {
    if (expirationTime instanceof Date) {
        return Math.floor(expirationTime.getTime() / 1000);
    }

    if (typeof expirationTime === 'number') {
        return issuedAt + Math.floor(expirationTime / 1000);
    }

    return issuedAt + 72 * 60 * 60;
}

function encodeJwtPart(value: Record<string, unknown>) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function createAccountBoundJwt(
    payload: AccountBoundJwtPayload,
    expirationTime: AccountBoundJwtExpiration,
) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const signingInput = [
        encodeJwtPart({ alg: 'HS256' }),
        encodeJwtPart({
            accountId: payload.accountId,
            aud: 'urn:gredice:audience:web',
            exp: resolveExpirationTime(expirationTime, issuedAt),
            iat: issuedAt,
            iss: 'urn:gredice:issuer:api',
            sub: payload.sub,
            tokenUse: 'account_delete',
        }),
    ].join('.');
    const signature = createHmac('sha256', await jwtSecretFactory())
        .update(signingInput)
        .digest('base64url');

    return `${signingInput}.${signature}`;
}

export function createJwt(
    userId: string,
    expirationTime?: CreateJwtExpiration,
    overrideConfig?: CreateJwtOverride,
): Promise<string>;
export function createJwt(
    payload: AccountBoundJwtPayload,
    expirationTime?: AccountBoundJwtExpiration,
): Promise<string>;
export function createJwt(
    payload: string | AccountBoundJwtPayload,
    expirationTime?: CreateJwtExpiration | AccountBoundJwtExpiration,
    overrideConfig?: CreateJwtOverride,
) {
    if (isAccountBoundJwtPayload(payload)) {
        return createAccountBoundJwt(
            payload,
            resolveAccountBoundExpiration(expirationTime),
        );
    }

    return rbac.createJwt(payload, expirationTime, overrideConfig);
}
