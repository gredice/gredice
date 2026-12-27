import { pbkdf2Sync } from 'node:crypto';
import { acceptsTracking, parseAcquisition } from '@gredice/js/acquisition';
import { userIdToPublicId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { notifyNewUserRegistered } from '@gredice/notifications';
import {
    blockLogin,
    changePassword,
    clearLoginFailedAttempts,
    createOrUpdateUserPasswordLogin,
    createOrUpdateUserWithOauth,
    createTemporaryUserAndAccount,
    createUserPasswordLogin,
    createUserWithPassword,
    doUseRefreshToken,
    ensureRegisteredUserAccount,
    getAccountUsers,
    getLastUserLogin,
    getUser,
    getUserDefaultGarden,
    getUserWithLogins,
    getUserWithLoginsByLogin,
    incLoginFailedAttempts,
    loginSuccessful,
    promoteTemporaryUser,
    retireTemporaryUserForCleanup,
    verifyPasswordLoginOnce,
} from '@gredice/storage';
import { z } from 'zod';
import { recordAcquisition } from '../../../lib/auth/acquisition';
import {
    clearCookie,
    createJwt,
    setCookie,
    verifyAccessJwt,
    verifyOAuthStateJwt,
} from '../../../lib/auth/auth';
import {
    sendChangePassword,
    sendEmailVerification,
} from '../../../lib/auth/email';
import {
    exchangeCodeForToken,
    fetchUserInfo,
    generateAuthUrl,
} from '../../../lib/auth/oauth';
import {
    createOAuthCallbackErrorRedirect,
    type OAuthCallbackProvider,
    oauthRedirectCookieName,
    oauthStateCookieName,
    oauthTimeZoneCookieName,
    resolveOAuthCallback,
    sanitizeOAuthCallbackUrl,
} from '../../../lib/auth/oauthCallbackContract';
import { createOAuthStateFromSession } from '../../../lib/auth/oauthSessionState';
import {
    resolvePostLoginAccountId,
    resolveTemporaryUserIdToRetire,
} from '../../../lib/auth/postLoginAccount';
import {
    clearRefreshCookie,
    setRefreshCookie,
} from '../../../lib/auth/refreshCookies';
import {
    accessTokenExpiry,
    accountCookieName,
    cookieDomain,
    refreshTokenCookieName,
    sessionCookieName,
} from '../../../lib/auth/sessionConfig';
import {
    issueSessionTokens,
    revokeSessionToken,
} from '../../../lib/auth/sessionTokens';
import { trackTemporaryAccount } from '../../../lib/auth/temporaryAccountAnalytics';
import {
    temporaryAccountClientAddress,
    temporaryAccountRateLimitAllows,
    temporaryAccountRateLimitRetryAfterSeconds,
} from '../../../lib/auth/temporaryAccountRateLimit';
import { touchTemporaryUserActivityBestEffort } from '../../../lib/auth/temporaryUserActivity';
import { sendWelcome } from '../../../lib/email/transactional';
import {
    deleteCookie as deleteContextCookie,
    getCookie,
    setCookie as setContextCookie,
} from '../../../lib/http/apiCookies';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import {
    type ApiContext as Context,
    defineApiRoute,
} from '../../../lib/http/apiRoute';
import { getPostHogClient } from '../../../lib/posthog-server';

const route = defineApiRoute({
    // Auth errors can contain JWT claims, query parameters, or email recipients.
    onError: (_error, path) => console.error('Auth route failed', { path }),
});

const failedAttemptClearTime = 1000 * 60; // 1 minute
const failedAttemptsBlock = 5;
const failedAttemptsBlockTime = 1000 * 60 * 60; // 1 hour

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every((item) => typeof item === 'string')
    );
}

type CurrentSessionClaims = {
    id: string;
    userName: string;
    role: string;
    accountIds: string[];
};

type CurrentClaims = CurrentSessionClaims & {
    achievementCount: number;
    publicId: string;
    displayName: string;
    avatarUrl: string | null;
    isTemporary: boolean;
};

function currentClaimsFromPayload(
    payload: unknown,
): CurrentSessionClaims | null {
    if (!isRecord(payload) || typeof payload.sub !== 'string') {
        return null;
    }

    const claims = payload.gredice;
    if (!isRecord(claims)) {
        return null;
    }

    const accountIds = claims.accountIds;
    if (
        typeof claims.userName !== 'string' ||
        typeof claims.role !== 'string' ||
        !isStringArray(accountIds)
    ) {
        return null;
    }

    return {
        id: payload.sub,
        userName: claims.userName,
        role: claims.role,
        accountIds,
    };
}

function currentClaimsFromUser(
    user: NonNullable<Awaited<ReturnType<typeof getUser>>>,
): CurrentClaims {
    return {
        id: user.id,
        publicId: userIdToPublicId(user.id),
        userName: user.userName,
        displayName: safeUserDisplayName(user.displayName ?? user.userName),
        avatarUrl: user.avatarUrl,
        achievementCount: user.achievementCount,
        role: user.role,
        accountIds: user.accounts.map((account) => account.accountId),
        isTemporary: user.isTemporary,
    };
}

async function currentClaimsFromSessionCookie(context: Context) {
    const sessionCookie = getCookie(context, sessionCookieName);
    if (!sessionCookie) {
        return null;
    }

    try {
        const { result, error } = await verifyAccessJwt(sessionCookie);
        if (error) {
            return null;
        }

        return currentClaimsFromPayload(result?.payload);
    } catch {
        return null;
    }
}

async function currentClaimsFromRefreshToken(context: Context) {
    const refreshToken = getCookie(context, refreshTokenCookieName);
    if (!refreshToken) {
        return null;
    }

    const refreshed = await doUseRefreshToken(refreshToken);
    if (!refreshed) {
        clearRefreshCookie(context);
        return null;
    }

    const user = await getUser(refreshed.userId);
    if (!user) {
        clearRefreshCookie(context);
        return null;
    }

    const accessToken = await createJwt(user.id, accessTokenExpiry);
    await Promise.all([
        setCookie(context, accessToken),
        setRefreshCookie(context, refreshToken),
    ]);

    if (user.isTemporary) {
        await touchTemporaryUserActivityBestEffort(user.id, {
            lastActiveAt: user.lastActiveAt,
        });
    }

    return currentClaimsFromUser(user);
}

async function getCurrentClaims(context: Context) {
    const sessionClaims = await currentClaimsFromSessionCookie(context);
    if (sessionClaims) {
        const user = await getUser(sessionClaims.id);
        if (!user) {
            return null;
        }
        if (user.isTemporary) {
            await touchTemporaryUserActivityBestEffort(user.id, {
                lastActiveAt: user.lastActiveAt,
            });
        }
        return currentClaimsFromUser(user);
    }

    return await currentClaimsFromRefreshToken(context);
}

async function getCurrentTemporaryClaims(context: Context) {
    const claims = await getCurrentClaims(context);
    return claims?.isTemporary ? claims : null;
}

function storeRedirectCookie(
    context: Context,
    provider: OAuthCallbackProvider,
    redirectUrl?: string,
) {
    const sanitized = sanitizeOAuthCallbackUrl(provider, redirectUrl);
    if (!sanitized) {
        deleteContextCookie(context, oauthRedirectCookieName);
        return;
    }

    setContextCookie(context, oauthRedirectCookieName, sanitized, {
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        maxAge: 600,
    });
}

function storeTimeZoneCookie(context: Context, timeZone?: string) {
    if (!timeZone) {
        deleteContextCookie(context, oauthTimeZoneCookieName);
        return;
    }
    // Basic validation: timezone should be a reasonable IANA timezone string
    if (!/^[A-Za-z_]+\/[A-Za-z_]+/.test(timeZone)) {
        deleteContextCookie(context, oauthTimeZoneCookieName);
        return;
    }
    setContextCookie(context, oauthTimeZoneCookieName, timeZone, {
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        maxAge: 600,
    });
}

function prepareOAuthCallback(
    context: Context,
    provider: OAuthCallbackProvider,
) {
    const timeZone = getCookie(context, oauthTimeZoneCookieName);
    const decision = resolveOAuthCallback({
        provider,
        code: context.req.query('code'),
        state: context.req.query('state'),
        storedState: getCookie(context, oauthStateCookieName),
        storedRedirect: getCookie(context, oauthRedirectCookieName),
        providerError: context.req.query('error'),
        providerErrorReason: context.req.query('error_reason'),
    });

    for (const cookieName of decision.clearCookieNames) {
        deleteContextCookie(context, cookieName);
    }

    return { decision, timeZone };
}

type AuthProvider = 'password' | 'google' | 'facebook';

type TrackAuthEventInput = {
    distinctId: string;
    event: string;
    email?: string;
    provider?: AuthProvider;
    properties?: Record<string, unknown>;
    setProperties?: Record<string, unknown>;
    setOnceProperties?: Record<string, unknown>;
};

function normalizeEmail(email?: string) {
    return email?.trim().toLowerCase();
}

async function findPasswordUser(email: string) {
    return (
        (await getUserWithLogins(email)) ??
        (await getUserWithLoginsByLogin('password', email))
    );
}

function setActiveAccountCookie(context: Context, accountId?: string) {
    if (!accountId) {
        return;
    }

    setContextCookie(context, accountCookieName, accountId, {
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
        domain: cookieDomain,
        maxAge: 365 * 24 * 60 * 60,
    });
}

async function getPostLoginAccountId(
    userId: string,
    selectedAccountId: string | undefined,
) {
    const user = await getUser(userId);
    const accountIds = user?.accounts.map((account) => account.accountId) ?? [];
    if (accountIds.length === 0) {
        return await ensureRegisteredUserAccount(userId);
    }

    const defaultGarden = await getUserDefaultGarden(userId);
    return resolvePostLoginAccountId({
        accountIds,
        defaultGardenAccountId: defaultGarden?.accountId,
        selectedAccountId,
    });
}

async function retireTemporaryUserBestEffort(
    userId: string | undefined,
    provider: AuthProvider,
) {
    if (!userId) {
        return false;
    }

    try {
        const retired = await retireTemporaryUserForCleanup(userId);
        if (retired) {
            await trackTemporaryAccount(
                'temporary_account_retired_on_login',
                userId,
                provider,
            );
        }
        return retired;
    } catch {
        console.warn(
            'Unable to retire temporary user after existing-user login',
        );
        return false;
    }
}

function getEmailDomain(email?: string) {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
        return undefined;
    }

    const atIndex = normalizedEmail.lastIndexOf('@');
    if (atIndex === -1 || atIndex === normalizedEmail.length - 1) {
        return undefined;
    }

    return normalizedEmail.slice(atIndex + 1);
}

function compactProperties(properties: Record<string, unknown>) {
    const compacted: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(properties)) {
        if (value !== undefined) {
            compacted[key] = value;
        }
    }
    return compacted;
}

async function trackAuthEvent({
    distinctId,
    event,
    email,
    provider,
    properties,
    setProperties,
    setOnceProperties,
}: TrackAuthEventInput) {
    const normalizedEmail = normalizeEmail(email);
    const eventProperties = compactProperties({
        email_domain: getEmailDomain(normalizedEmail),
        provider,
        ...properties,
    });
    const personProperties = compactProperties({
        auth_provider: provider,
        email: normalizedEmail,
        ...setProperties,
    });
    const personPropertiesOnce = compactProperties({
        ...setOnceProperties,
    });

    await (await getPostHogClient()).capture({
        distinctId,
        event,
        properties: compactProperties({
            ...eventProperties,
            ...(Object.keys(personProperties).length > 0
                ? { $set: personProperties }
                : {}),
            ...(Object.keys(personPropertiesOnce).length > 0
                ? { $set_once: personPropertiesOnce }
                : {}),
        }),
    });
}

const app = {
    postAcquisition: route(
        '/acquisition',
        zValidator('json', z.object({ touch: z.string().max(40) }).strict()),
        async (context) => {
            const headers = context.req.raw.headers;
            const origin = headers.get('origin');
            if (
                !acceptsTracking(headers) ||
                !origin ||
                ![
                    'https://vrt.gredice.com',
                    'https://vrt.gredice.test',
                ].includes(origin)
            )
                return context.json({ error: 'Forbidden' }, { status: 403 });
            const touch = parseAcquisition(context.req.valid('json').touch);
            if (!touch)
                return context.json(
                    { error: 'Invalid source' },
                    { status: 400 },
                );
            const claims = await currentClaimsFromSessionCookie(context);
            if (!claims)
                return context.json({ error: 'Unauthorized' }, { status: 401 });
            recordAcquisition(claims.id, 'entry', touch);
            return context.body(null, 204);
        },
    ),
    postTemporary: route(
        '/temporary',
        describeRoute({
            description:
                'Create or reuse a temporary user session for signed-out garden visitors.',
        }),
        async (context) => {
            const existingClaims = await getCurrentClaims(context);
            if (existingClaims) {
                if (existingClaims.isTemporary) {
                    await touchTemporaryUserActivityBestEffort(
                        existingClaims.id,
                        { force: true },
                    );
                }
                return context.json(existingClaims);
            }

            const withinRateLimit = await temporaryAccountRateLimitAllows(
                temporaryAccountClientAddress(context.req.raw.headers),
            );
            if (!withinRateLimit) {
                context.header(
                    'Retry-After',
                    temporaryAccountRateLimitRetryAfterSeconds.toString(),
                );
                return context.json(
                    {
                        error: 'Too many temporary account requests',
                        errorCode: 'rate_limited',
                    },
                    429,
                );
            }

            const temporary = await createTemporaryUserAndAccount();
            const { accessToken, refreshToken } = await issueSessionTokens(
                temporary.userId,
            );
            await Promise.all([
                setCookie(context, accessToken),
                setRefreshCookie(context, refreshToken),
            ]);
            setActiveAccountCookie(context, temporary.accountId);
            await trackTemporaryAccount(
                'temporary_account_created',
                temporary.userId,
            );

            return context.json(
                {
                    id: temporary.userId,
                    publicId: userIdToPublicId(temporary.userId),
                    userName: temporary.userName,
                    displayName: temporary.displayName,
                    avatarUrl: null,
                    role: 'user',
                    accountIds: [temporary.accountId],
                    isTemporary: true,
                },
                201,
            );
        },
    ),
    postLogin: route(
        '/login',
        describeRoute({
            description: 'Login with email and password',
        }),
        zValidator(
            'json',
            z.object({
                email: z.string(),
                password: z.string(),
            }),
        ),
        async (context) => {
            const { email, password } = context.req.valid('json');
            const normalizedEmail = normalizeEmail(email);
            if (!normalizedEmail) {
                return context.json(
                    {
                        error: 'User not found',
                        errorCode: 'user_not_found',
                    },
                    { status: 404 },
                );
            }

            const temporaryClaims = await getCurrentTemporaryClaims(context);
            const user = await findPasswordUser(normalizedEmail);
            if (!user) {
                console.debug('User not found');
                return context.json(
                    {
                        error: 'User not found',
                        errorCode: 'user_not_found',
                    },
                    { status: 404 },
                );
            }

            const login = user.usersLogins.find(
                (login) =>
                    login.loginType === 'password' &&
                    login.loginId === normalizedEmail,
            );
            if (!login) {
                console.debug('User login not found');
                return context.json(
                    {
                        error: 'User not found',
                        errorCode: 'user_not_found',
                    },
                    { status: 404 },
                );
            }

            // TODO: Move to Auth library
            // Check if user is blocked
            if (
                login.blockedUntil &&
                login.blockedUntil.getTime() > Date.now()
            ) {
                console.debug('User blocked');
                return context.json(
                    {
                        error: 'User blocked',
                        errorCode: 'user_blocked',
                        blockedUntil: login.blockedUntil.toISOString(),
                    },
                    { status: 404 },
                );
            }

            // Extract salt and password hash from login
            const { salt, password: storedHash } = JSON.parse(login.loginData);
            if (!salt || !storedHash) {
                console.debug('User password login data corrupted', login.id);
                return context.json(
                    {
                        error: 'User not found',
                        errorCode: 'user_not_found',
                    },
                    { status: 404 },
                );
            }

            // Check if password is correct
            const checkHash = pbkdf2Sync(
                password,
                salt,
                10000,
                512,
                'sha512',
            ).toString('hex');
            if (checkHash !== storedHash) {
                console.debug('User password not matching');

                // TODO: Move to Auth library
                // Clear failed attempts after some time or block user
                // then increment failed attempts in any case
                if (
                    login.lastFailedAttempt &&
                    login.lastFailedAttempt.getTime() + failedAttemptClearTime <
                        Date.now()
                ) {
                    await clearLoginFailedAttempts(login.id);
                } else if (login.failedAttempts + 1 >= failedAttemptsBlock) {
                    await blockLogin(
                        login.id,
                        new Date(Date.now() + failedAttemptsBlockTime),
                    );
                }
                await incLoginFailedAttempts(login.id);

                return context.json(
                    {
                        error: 'User login failed attempt',
                        errorCode: 'login_failed',
                        leftAttempts:
                            failedAttemptsBlock - login.failedAttempts,
                    },
                    { status: 404 },
                );
            }

            // TODO: Move to Auth library
            // Clear failed attempts on successful login
            if (login.failedAttempts > 0) {
                await clearLoginFailedAttempts(login.id);
            }

            // Check email verified
            const { isVerified } = JSON.parse(login.loginData);
            if (isVerified !== true) {
                console.warn('User email not verified', {
                    loginId: login.id,
                    provider: 'email',
                    userId: user.id,
                });
                return context.json(
                    {
                        error: 'User email not verified',
                        errorCode: 'verify_email',
                    },
                    { status: 403 },
                );
            }

            const { accessToken, refreshToken } = await issueSessionTokens(
                user.id,
            );
            const temporaryUserIdToRetire = resolveTemporaryUserIdToRetire({
                authenticatedUserId: user.id,
                currentTemporaryUserId: temporaryClaims?.id,
            });
            await Promise.all([
                setCookie(context, accessToken),
                loginSuccessful(login.id),
                setRefreshCookie(context, refreshToken),
            ]);
            const retiredTemporaryUser = await retireTemporaryUserBestEffort(
                temporaryUserIdToRetire,
                'password',
            );
            setActiveAccountCookie(
                context,
                await getPostLoginAccountId(
                    user.id,
                    getCookie(context, accountCookieName),
                ),
            );

            await trackAuthEvent({
                distinctId: user.id,
                email: normalizedEmail,
                event: 'user_logged_in',
                provider: 'password',
                properties: {
                    retired_temporary_account: retiredTemporaryUser,
                },
            });

            return context.json({
                token: accessToken,
                refreshToken,
            });
        },
    ),
    getGoogle: route(
        '/google',
        describeRoute({
            description: 'Redirect to Google OAuth login',
        }),
        zValidator(
            'query',
            z.object({
                redirect: z.string().optional(),
                timeZone: z.string().optional(),
            }),
        ),
        async (context) => {
            const query = context.req.valid('query');
            const state = await createOAuthStateFromSession(
                getCookie(context, sessionCookieName),
            );
            storeRedirectCookie(context, 'google', query?.redirect);
            storeTimeZoneCookie(context, query?.timeZone);
            const authUrl = generateAuthUrl('google', state);

            // Store state in cookie for verification
            setContextCookie(context, oauthStateCookieName, state, {
                httpOnly: true,
                secure: true,
                sameSite: 'Lax',
                maxAge: 600,
            });

            return context.redirect(authUrl);
        },
    ),
    getGoogleCallback: route(
        '/google/callback',
        describeRoute({
            description: 'Google OAuth callback',
        }),
        async (context) => {
            const { decision, timeZone } = prepareOAuthCallback(
                context,
                'google',
            );
            if (decision.kind === 'redirect') {
                return context.redirect(decision.redirectUrl);
            }

            try {
                let currentUserId: string | undefined;
                try {
                    const { result, error } = await verifyOAuthStateJwt(
                        decision.state,
                    );
                    if (error || !result?.payload.sub) {
                        throw new Error('Invalid state token');
                    }
                    currentUserId = result.payload.sub;
                    console.debug(
                        'Authenticated user is adding an OAuth login method.',
                    );
                } catch {
                    // Note: this means user is not authenticated, and we can proceed with
                    // user creation but will not allow provider assignment to existing user
                    console.debug(
                        'User not authenticated, proceeding with OAuth flow without existing user assignment',
                    );
                }

                const tokenData = await exchangeCodeForToken(
                    'google',
                    decision.code,
                );
                const userInfo = await fetchUserInfo(
                    'google',
                    tokenData.access_token,
                );
                const oauthResult = await createOrUpdateUserWithOauth(
                    {
                        email: userInfo.email,
                        emailVerified: userInfo.emailVerified,
                        providerUserId: userInfo.id,
                        provider: 'google',
                    },
                    currentUserId,
                    timeZone,
                );
                const { userId, loginId, isNewUser, temporaryUserIdToRetire } =
                    oauthResult;

                if (isNewUser) {
                    if (acceptsTracking(context.req.raw.headers))
                        recordAcquisition(userId, 'registered');
                    await notifyNewUserRegistered(userId);
                }

                const { accessToken, refreshToken } =
                    await issueSessionTokens(userId);
                await Promise.all([
                    setCookie(context, accessToken),
                    loginSuccessful(loginId),
                    setRefreshCookie(context, refreshToken),
                ]);
                const retiredTemporaryUser =
                    await retireTemporaryUserBestEffort(
                        temporaryUserIdToRetire,
                        'google',
                    );
                setActiveAccountCookie(
                    context,
                    await getPostLoginAccountId(
                        userId,
                        getCookie(context, accountCookieName),
                    ),
                );

                await trackAuthEvent({
                    distinctId: userId,
                    email: userInfo.email,
                    event: isNewUser ? 'user_signed_up' : 'user_logged_in',
                    provider: 'google',
                    properties: {
                        retired_temporary_account: retiredTemporaryUser,
                    },
                    setProperties: {
                        name: userInfo.name,
                    },
                    setOnceProperties: isNewUser
                        ? {
                              signed_up_at: new Date().toISOString(),
                              signup_provider: 'google',
                          }
                        : undefined,
                });

                if (isNewUser && currentUserId === userId) {
                    await trackTemporaryAccount(
                        'temporary_account_promoted',
                        userId,
                        'google',
                    );
                }

                if (currentUserId && !isNewUser) {
                    await trackAuthEvent({
                        distinctId: userId,
                        email: userInfo.email,
                        event: 'user_auth_method_added',
                        provider: 'google',
                        properties: {
                            auth_method: 'google',
                        },
                        setProperties: {
                            name: userInfo.name,
                        },
                    });
                }

                const redirectUrl = new URL(decision.callbackUrl);
                // Pass tokens to frontend via URL fragment (hash) so they don't appear in logs/referrer
                redirectUrl.hash = `token=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`;

                return context.redirect(redirectUrl.toString());
            } catch {
                console.error('Google OAuth callback failed', {
                    provider: 'google',
                    reason: 'callback_error',
                });
                const redirectUrl = createOAuthCallbackErrorRedirect(
                    'google',
                    decision.callbackUrl,
                    'callback_error',
                );

                return context.redirect(redirectUrl);
            }
        },
    ),
    getFacebook: route(
        '/facebook',
        describeRoute({
            description: 'Redirect to Facebook OAuth login',
        }),
        zValidator(
            'query',
            z.object({
                redirect: z.string().optional(),
                timeZone: z.string().optional(),
            }),
        ),
        async (context) => {
            const query = context.req.valid('query');
            const state = await createOAuthStateFromSession(
                getCookie(context, sessionCookieName),
            );
            const authUrl = generateAuthUrl('facebook', state);

            // Store state in cookie for verification
            storeRedirectCookie(context, 'facebook', query?.redirect);
            storeTimeZoneCookie(context, query?.timeZone);
            setContextCookie(context, oauthStateCookieName, state, {
                httpOnly: true,
                secure: true,
                sameSite: 'Lax',
                maxAge: 600,
            });

            return context.redirect(authUrl);
        },
    ),
    getFacebookCallback: route(
        '/facebook/callback',
        describeRoute({
            description: 'Facebook OAuth callback',
        }),
        async (context) => {
            const { decision, timeZone } = prepareOAuthCallback(
                context,
                'facebook',
            );
            if (decision.kind === 'redirect') {
                return context.redirect(decision.redirectUrl);
            }

            try {
                let currentUserId: string | undefined;
                try {
                    const { result, error } = await verifyOAuthStateJwt(
                        decision.state,
                    );
                    if (error || !result?.payload.sub) {
                        throw new Error('Invalid state token');
                    }
                    currentUserId = result.payload.sub;
                    console.debug(
                        'Authenticated user is adding an OAuth login method.',
                    );
                } catch {
                    // Note: this means user is not authenticated, and we can proceed with
                    // user creation but will not allow provider assignment to existing user
                    console.debug(
                        'User not authenticated, proceeding with OAuth flow without existing user assignment',
                    );
                }

                const tokenData = await exchangeCodeForToken(
                    'facebook',
                    decision.code,
                );
                const userInfo = await fetchUserInfo(
                    'facebook',
                    tokenData.access_token,
                );
                const oauthResult = await createOrUpdateUserWithOauth(
                    {
                        email: userInfo.email,
                        emailVerified: userInfo.emailVerified,
                        providerUserId: userInfo.id,
                        provider: 'facebook',
                    },
                    currentUserId,
                    timeZone,
                );
                const { userId, loginId, isNewUser, temporaryUserIdToRetire } =
                    oauthResult;

                if (isNewUser) {
                    if (acceptsTracking(context.req.raw.headers))
                        recordAcquisition(userId, 'registered');
                    await notifyNewUserRegistered(userId);
                }

                const { accessToken, refreshToken } =
                    await issueSessionTokens(userId);
                await Promise.all([
                    setCookie(context, accessToken),
                    loginSuccessful(loginId),
                    setRefreshCookie(context, refreshToken),
                ]);
                const retiredTemporaryUser =
                    await retireTemporaryUserBestEffort(
                        temporaryUserIdToRetire,
                        'facebook',
                    );
                setActiveAccountCookie(
                    context,
                    await getPostLoginAccountId(
                        userId,
                        getCookie(context, accountCookieName),
                    ),
                );

                await trackAuthEvent({
                    distinctId: userId,
                    email: userInfo.email,
                    event: isNewUser ? 'user_signed_up' : 'user_logged_in',
                    provider: 'facebook',
                    properties: {
                        retired_temporary_account: retiredTemporaryUser,
                    },
                    setProperties: {
                        name: userInfo.name,
                    },
                    setOnceProperties: isNewUser
                        ? {
                              signed_up_at: new Date().toISOString(),
                              signup_provider: 'facebook',
                          }
                        : undefined,
                });

                if (isNewUser && currentUserId === userId) {
                    await trackTemporaryAccount(
                        'temporary_account_promoted',
                        userId,
                        'facebook',
                    );
                }

                if (currentUserId && !isNewUser) {
                    await trackAuthEvent({
                        distinctId: userId,
                        email: userInfo.email,
                        event: 'user_auth_method_added',
                        provider: 'facebook',
                        properties: {
                            auth_method: 'facebook',
                        },
                        setProperties: {
                            name: userInfo.name,
                        },
                    });
                }

                const redirectUrl = new URL(decision.callbackUrl);
                // Pass tokens to frontend via URL fragment (hash) so they don't appear in logs/referrer
                redirectUrl.hash = `token=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`;

                return context.redirect(redirectUrl.toString());
            } catch {
                console.error('Facebook OAuth callback failed', {
                    provider: 'facebook',
                    reason: 'callback_error',
                });
                const redirectUrl = createOAuthCallbackErrorRedirect(
                    'facebook',
                    decision.callbackUrl,
                    'callback_error',
                );

                return context.redirect(redirectUrl);
            }
        },
    ),
    getCurrentClaims: route(
        '/current-claims',
        describeRoute({
            description:
                'Get current user claims and profile fields from a verified or refreshed session token.',
        }),
        async (context) => {
            context.header('Cache-Control', 'private, no-store');
            const selectedAccountId = getCookie(context, accountCookieName);
            const claims = await getCurrentClaims(context);
            if (!claims) {
                const returningUser = selectedAccountId
                    ? (await getAccountUsers(selectedAccountId)).some(
                          (accountUser) => !accountUser.user.isTemporary,
                      )
                    : false;
                return context.json(
                    { error: 'Unauthorized', returningUser },
                    { status: 401 },
                );
            }

            if (!claims.isTemporary && claims.accountIds.length === 0) {
                const accountId = await ensureRegisteredUserAccount(claims.id);
                setActiveAccountCookie(context, accountId);
                return context.json({ ...claims, accountIds: [accountId] });
            }

            return context.json(claims);
        },
    ),
    getLastLogin: route(
        '/last-login',
        describeRoute({
            description: 'Get last login for the current user',
        }),
        async (context) => {
            context.header('Cache-Control', 'private, no-store');
            const refreshToken = getCookie(context, refreshTokenCookieName);
            if (!refreshToken) {
                return context.json({ provider: null });
            }

            const refreshed = await doUseRefreshToken(refreshToken);
            if (!refreshed) {
                await clearRefreshCookie(context);
                return context.json({ provider: null });
            }

            const login = await getLastUserLogin(refreshed.userId);
            return context.json({
                provider: login?.loginType ?? null,
            });
        },
    ),
    postChangePassword: route(
        '/change-password',
        describeRoute({
            description: 'Change password using token from email',
        }),
        zValidator(
            'json',
            z.object({
                password: z.string(),
                token: z.string(),
            }),
        ),
        async (context) => {
            const { password, token } = context.req.valid('json');

            // Read email from JWT token and verify it
            const { result } = await verifyAccessJwt(token, {
                expiry: '1h',
            });
            const emailOrUserId = result?.payload.sub;
            if (!emailOrUserId) {
                console.warn('Token is invalid');
                return context.json(
                    {
                        error: 'Token is invalid',
                    },
                    { status: 400 },
                );
            }

            // Get user with logins (via email)
            let userWithLogins = await getUserWithLogins(emailOrUserId);
            if (!userWithLogins) {
                const user = await getUser(emailOrUserId);
                if (user) {
                    userWithLogins = await getUserWithLogins(user.userName);
                }
                if (!userWithLogins) {
                    console.debug('User does not exist');
                    return context.json(
                        {
                            error: 'User not found',
                        },
                        { status: 404 },
                    );
                }
            }

            // Set email as verified
            const userLogin = userWithLogins.usersLogins.find(
                (login) =>
                    login.loginId === emailOrUserId &&
                    login.loginType === 'password',
            );
            const isAddingPasswordLogin = !userLogin;
            if (!userLogin) {
                console.debug(
                    'User password login not found',
                    'creating password login...',
                );
                await createUserPasswordLogin(
                    userWithLogins.id,
                    emailOrUserId,
                    password,
                );
            } else {
                console.debug(
                    'User password login found',
                    'updating password...',
                );
                await changePassword(userLogin.id, password);
            }

            if (isAddingPasswordLogin) {
                await trackAuthEvent({
                    distinctId: userWithLogins.id,
                    email: userWithLogins.userName,
                    event: 'user_auth_method_added',
                    provider: 'password',
                    properties: {
                        auth_method: 'password',
                        source: 'change_password',
                    },
                });
            }

            await trackAuthEvent({
                distinctId: userWithLogins.id,
                email: userWithLogins.userName,
                event: 'password_changed',
                provider: 'password',
            });

            return context.json({
                message: 'Password changed successfully',
            });
        },
    ),
    postLogout: route(
        '/logout',
        describeRoute({
            description: 'Logout user by clearing the session cookie',
        }),
        async (context) => {
            const sessionCookie = getCookie(context, sessionCookieName);
            let userId: string | undefined;
            if (sessionCookie) {
                try {
                    const { result } = await verifyAccessJwt(sessionCookie);
                    userId = result?.payload.sub ?? undefined;
                } catch {
                    // ignore
                }
            }
            const refreshToken = getCookie(context, refreshTokenCookieName);
            if (refreshToken) {
                await revokeSessionToken(refreshToken);
            }
            await clearCookie(context);
            await clearRefreshCookie(context);
            if (userId) {
                await trackAuthEvent({
                    distinctId: userId,
                    event: 'user_logged_out',
                });
            }
            return context.json({
                message: 'Logged out successfully',
            });
        },
    ),
    postRegister: route(
        '/register',
        describeRoute({
            description: 'Register a new user with email and password',
        }),
        zValidator(
            'json',
            z.object({
                touch: z.string().max(40).optional(),
                email: z.string(),
                password: z.string(),
            }),
        ),
        async (context) => {
            const { email, password } = context.req.valid('json');
            const normalizedEmail = normalizeEmail(email);
            if (!normalizedEmail) {
                return context.json(
                    {
                        error: 'Email is required',
                    },
                    { status: 400 },
                );
            }

            const temporaryClaims = await getCurrentTemporaryClaims(context);
            const user = await findPasswordUser(normalizedEmail);
            if (user && (!temporaryClaims || user.id !== temporaryClaims.id)) {
                console.debug('User already exists');
                await trackAuthEvent({
                    distinctId: user.id,
                    email: user.userName,
                    event: 'user_signup_failed',
                    provider: 'password',
                    properties: {
                        reason: 'already_exists',
                    },
                });
                // TODO: Instead, do login flow (redirect to login url)
                return context.json(
                    {
                        error: 'User already exists',
                    },
                    { status: 400 },
                );
            }

            const userId = temporaryClaims
                ? temporaryClaims.id
                : await createUserWithPassword(normalizedEmail, password);
            if (temporaryClaims) {
                await createOrUpdateUserPasswordLogin(
                    temporaryClaims.id,
                    normalizedEmail,
                    password,
                );
            }

            const touch = parseAcquisition(context.req.valid('json').touch);
            if (touch && acceptsTracking(context.req.raw.headers))
                recordAcquisition(userId, 'entry', touch);
            await trackAuthEvent({
                distinctId: userId,
                email: normalizedEmail,
                event: 'user_signed_up',
                provider: 'password',
                properties: {
                    signup_from_temporary_account: Boolean(temporaryClaims),
                },
                setOnceProperties: {
                    signed_up_at: new Date().toISOString(),
                    signup_provider: 'password',
                },
            });

            await notifyNewUserRegistered(userId);

            await sendEmailVerification(normalizedEmail);

            await trackAuthEvent({
                distinctId: userId,
                email: normalizedEmail,
                event: 'user_verification_email_sent',
                provider: 'password',
                properties: {
                    trigger: 'signup',
                },
            });

            return context.json(
                {
                    message: 'User created successfully',
                },
                { status: 201 },
            );
        },
    ),
    postSendChangePasswordEmail: route(
        '/send-change-password-email',
        describeRoute({
            description: 'Send change password email to user',
        }),
        zValidator(
            'json',
            z.object({
                email: z.string(),
            }),
        ),
        async (context) => {
            const { email } = context.req.valid('json');
            const normalizedEmail = normalizeEmail(email);
            if (!normalizedEmail) {
                return context.json(
                    {
                        error: 'User not found',
                    },
                    { status: 404 },
                );
            }

            const user = await findPasswordUser(normalizedEmail);
            if (!user) {
                console.debug('User does not exist');
                return context.json(
                    {
                        error: 'User not found',
                    },
                    { status: 404 },
                );
            }

            // Send email
            await sendChangePassword(normalizedEmail);

            await trackAuthEvent({
                distinctId: user.id,
                email: user.userName,
                event: 'password_reset_requested',
                provider: 'password',
            });

            return context.json({
                message: 'Change password email sent successfully',
            });
        },
    ),
    postSendVerifyEmail: route(
        '/send-verify-email',
        describeRoute({
            description: 'Send email verification to user',
        }),
        zValidator(
            'json',
            z.object({
                email: z.string(),
            }),
        ),
        async (context) => {
            const { email } = context.req.valid('json');
            const normalizedEmail = normalizeEmail(email);
            if (!normalizedEmail) {
                return context.json(
                    {
                        error: 'User not found',
                    },
                    { status: 404 },
                );
            }

            const user = await findPasswordUser(normalizedEmail);
            if (!user) {
                console.debug('User does not exist');
                return context.json(
                    {
                        error: 'User not found',
                    },
                    { status: 404 },
                );
            }

            // Send email
            await sendEmailVerification(normalizedEmail);

            await trackAuthEvent({
                distinctId: user.id,
                email: normalizedEmail,
                event: 'user_verification_email_sent',
                provider: 'password',
                properties: {
                    trigger: 'manual',
                },
            });

            return context.json({
                message: 'Verify email sent successfully',
            });
        },
    ),
    postVerifyEmail: route(
        '/verify-email',
        describeRoute({
            description: 'Verify user email using token from email',
        }),
        zValidator(
            'json',
            z.object({
                token: z.string(),
            }),
        ),
        async (context) => {
            const { token } = context.req.valid('json');

            // Read email from JWT token and verify it
            const { result } = await verifyAccessJwt(token, {
                expiry: '1h',
            });
            const email = result?.payload.sub;
            if (!email) {
                console.warn('Token is invalid');
                return context.json(
                    {
                        error: 'Token is invalid',
                    },
                    { status: 400 },
                );
            }

            // Get user with logins
            const user = await findPasswordUser(email);
            if (!user) {
                console.debug('User does not exist');
                return context.json(
                    {
                        error: 'Token is invalid',
                    },
                    { status: 400 },
                );
            }

            // Set email as verified (idempotent)
            const userLogin = user.usersLogins.find(
                (login) =>
                    login.loginId === email && login.loginType === 'password',
            );
            if (!userLogin) {
                console.debug('User login not found');
                return context.json(
                    {
                        error: 'Token is invalid',
                    },
                    { status: 400 },
                );
            }
            const loginData = JSON.parse(userLogin.loginData);

            // Helper to log in and respond
            async function loginAndRespond(alreadyVerified: boolean = false) {
                if (!user || !userLogin) {
                    console.debug('User or user login not found');
                    throw new Error('User or user login not found');
                }

                const { accessToken, refreshToken } = await issueSessionTokens(
                    user.id,
                );
                await Promise.all([
                    setCookie(context, accessToken),
                    loginSuccessful(userLogin.id),
                    setRefreshCookie(context, refreshToken),
                ]);
                return context.json({
                    token: accessToken,
                    refreshToken,
                    ...(alreadyVerified ? { alreadyVerified: true } : {}),
                });
            }

            const verification =
                loginData.isVerified === true
                    ? 'verified'
                    : await verifyPasswordLoginOnce(userLogin.id, email);
            if (verification === 'missing')
                return context.json({ error: 'Token is invalid' }, 400);
            const alreadyVerified = verification === 'verified';
            const promotingGuest = user.isTemporary;
            if (promotingGuest) {
                await promoteTemporaryUser({
                    userId: user.id,
                    userName: email,
                });
                await trackTemporaryAccount(
                    'temporary_account_promoted',
                    user.id,
                    'password',
                );
            }
            if (
                (!alreadyVerified || promotingGuest) &&
                acceptsTracking(context.req.raw.headers)
            ) {
                recordAcquisition(user.id, 'registered');
            }
            if (alreadyVerified) {
                return loginAndRespond(true);
            }
            await trackAuthEvent({
                distinctId: user.id,
                email,
                event: 'user_email_verified',
                provider: 'password',
                properties: {
                    verification_method: 'email_link',
                },
            });

            // Send welcome message
            await sendWelcome(email, {
                email,
                ctaUrl: 'https://vrt.gredice.com',
            });

            return loginAndRespond(false);
        },
    ),
};

export default app;
