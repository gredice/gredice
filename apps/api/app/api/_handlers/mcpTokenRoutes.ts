import { z } from 'zod';
import { createMcpReadJwt, mcpReadScope } from '../../../lib/auth/auth';
import {
    accessTokenExpiryMs,
    accountCookieName,
    impersonationFlagCookieName,
    impersonationRefreshCookieName,
    refreshTokenCookieName,
    sessionCookieName,
} from '../../../lib/auth/sessionConfig';
import { getCookie } from '../../../lib/http/apiCookies';
import { describeRoute, validator } from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';

const localHosts = new Set([
    'www.gredice.test',
    'localhost',
    '127.0.0.1',
    '[::1]',
]);

function isTrustedOrigin(origin: string | undefined) {
    if (origin === 'https://www.gredice.com') {
        return true;
    }
    if (
        !origin ||
        (process.env.NODE_ENV !== 'development' &&
            process.env.VERCEL_ENV !== 'development')
    ) {
        return false;
    }
    const url = URL.parse(origin);
    return (
        url?.origin === origin &&
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        localHosts.has(url.hostname)
    );
}

export const postMcpToken = defineApiRoute<{ Variables: AuthVariables }>()(
    '/tokens',
    describeRoute({
        description:
            'Issue a short-lived token for read-only access to the selected account’s gardens in the Gredice MCP server. Call from the signed-in Gredice website.',
        tags: ['MCP'],
        security: [{ cookieAuth: [] }],
        responses: {
            201: {
                description: 'MCP access token for the selected account.',
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            required: ['token', 'expiresAt', 'scope'],
                            properties: {
                                token: { type: 'string' },
                                expiresAt: {
                                    type: 'string',
                                    format: 'date-time',
                                },
                                scope: { type: 'string', const: mcpReadScope },
                            },
                        },
                    },
                },
            },
            400: {
                description: 'The request body must be an empty JSON object.',
            },
            401: { description: 'A signed-in session is required.' },
            403: {
                description:
                    'The origin, session type, or selected account cannot issue tokens.',
            },
            415: { description: 'The request must use application/json.' },
        },
    }),
    (context, next) => {
        context.header('Cache-Control', 'no-store');
        if (!isTrustedOrigin(context.req.header('Origin'))) {
            return context.json({ error: 'Forbidden origin' }, 403);
        }
        const contentType = context.req
            .header('Content-Type')
            ?.split(';', 1)[0];
        if (contentType?.trim().toLowerCase() !== 'application/json') {
            return context.json({ error: 'Expected application/json' }, 415);
        }
        if (
            context.req.header('Authorization') ||
            (!getCookie(context, sessionCookieName) &&
                !getCookie(context, refreshTokenCookieName))
        ) {
            return context.json({ error: 'Sign in to Gredice' }, 401);
        }
        if (
            getCookie(context, impersonationFlagCookieName) === '1' ||
            getCookie(context, impersonationRefreshCookieName)
        ) {
            return context.json(
                { error: 'End impersonation before issuing an MCP token' },
                403,
            );
        }
        return next();
    },
    authValidator(['user', 'admin']),
    validator('json', z.strictObject({}), (result, context) => {
        if (!result.success) {
            return context.json(
                { error: 'Expected an empty JSON object' },
                400,
            );
        }
    }),
    async (context) => {
        const { user, accountId } = context.get('authContext');
        const selectedAccount = getCookie(context, accountCookieName);
        if (
            user.isTemporary ||
            (selectedAccount && selectedAccount !== accountId)
        ) {
            return context.json({ error: 'No eligible account selected' }, 403);
        }
        const expiresAt = new Date(
            Math.floor(Date.now() / 1000) * 1000 + accessTokenExpiryMs,
        );
        const token = await createMcpReadJwt(user.id, accountId, expiresAt);
        return context.json(
            { token, expiresAt: expiresAt.toISOString(), scope: mcpReadScope },
            201,
        );
    },
);
