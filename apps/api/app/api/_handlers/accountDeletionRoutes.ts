import { sendEmail } from '@gredice/email/acs';
import {
    AccountDeletionRequiresReviewError,
    AccountDeletionScopeChangedError,
    deleteAccountWithDependencies,
    getAccountDeletionDetails,
    getRefreshTokenUserId,
    StripeCheckoutAttemptInProgressError,
} from '@gredice/storage';
import { accountDeletionMessage } from '@gredice/transactional/emails/Account/deletionMessage';
import { z } from 'zod';
import { processPostHogErasures } from '../../../lib/accounts/postHogErasure';
import {
    clearCookie,
    createJwt,
    verifyAccessJwt,
    verifyJwt,
} from '../../../lib/auth/auth';
import { clearRefreshCookie } from '../../../lib/auth/refreshCookies';
import {
    accountCookieName,
    cookieDomain,
    refreshTokenCookieName,
    sessionCookieName,
} from '../../../lib/auth/sessionConfig';
import { authSecurity } from '../../../lib/docs/security';
import { deleteAccountPreviews } from '../../../lib/garden/deleteAccountPreviews';
import { deleteCookie, getCookie } from '../../../lib/http/apiCookies';
import { describeRoute, validator } from '../../../lib/http/apiOpenApi';
import {
    type ApiContext,
    defineApiRoute,
    type MiddlewareHandler,
} from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';

type Environment = { Variables: AuthVariables };
const route = defineApiRoute<Environment>({
    // Provider and database errors can contain recipient data.
    onError: (_error, path) =>
        console.error('Account deletion failed', { path }),
});
const privateResponse: MiddlewareHandler<Environment> = async (
    context,
    next,
) => {
    context.header('Cache-Control', 'private, no-store');
    await next();
};
const member = authValidator(['user', 'admin']);
const account = z.object({ accountId: z.string().min(1) });
const link = z.object({ token: z.string().min(1).max(4096) });
const invalidLink = {
    error: 'Poveznica je nevažeća, istekla je ili je već iskorištena.',
};
const changed = {
    code: 'changed',
    error: 'Račun se promijenio. Ponovno otvori postavke i provjeri koji račun želiš obrisati.',
};

const linkWithScope = link.extend({
    hasOtherAccounts: z.boolean(),
    gardenVersion: z.string().length(64),
});
function validateLink<S extends typeof link | typeof linkWithScope>(body: S) {
    return validator('json', body, (result, context) => {
        if (!result.success) return context.json(invalidLink, 400);
    });
}

async function currentAccount(
    context: ApiContext<Environment>,
    accountId: string,
) {
    const auth = context.get('authContext');
    if (auth.accountId !== accountId || auth.user.isTemporary) return null;
    return getAccountDeletionDetails(accountId, auth.userId);
}

async function linkAccount(token: string) {
    const { result } = await verifyJwt(token);
    const claims = result?.payload;
    if (
        claims?.tokenUse !== 'account_delete' ||
        !claims.sub ||
        typeof claims.accountId !== 'string' ||
        typeof claims.exp !== 'number'
    )
        return null;
    return getAccountDeletionDetails(claims.accountId, claims.sub);
}

// The message may be opened signed out or in someone else's browser. Never
// log out an unrelated session or discard a remaining account's credentials.
async function sessionOwner(context: ApiContext<Environment>) {
    const session = getCookie(context, sessionCookieName);
    if (session) {
        const { result } = await verifyAccessJwt(session);
        if (result?.payload.sub) return result.payload.sub;
    }
    const refresh = getCookie(context, refreshTokenCookieName);
    return refresh ? (await getRefreshTokenUserId(refresh))?.userId : undefined;
}

const accountDeletionRoutes = {
    getDeleteRequest: route(
        '/delete-request',
        describeRoute({
            description:
                'Check eligibility and review the current account before requesting deletion.',
            security: authSecurity,
        }),
        privateResponse,
        member,
        validator('query', account.partial()),
        async (context) => {
            // Older clients supplied the expected account as a query parameter.
            const legacy = context.req.valid('query').accountId;
            const expected =
                context.req.header('x-gredice-expected-account-id') ?? legacy;
            if (!expected || (legacy && legacy !== expected))
                return context.json(changed, 409);
            const details = await currentAccount(context, expected);
            if (!details) return context.json(changed, 409);
            if ('error' in details) return context.json(details, 409);
            const { email, gardenNames, hasOtherAccounts, accountLabel } =
                details;
            return context.json({
                email,
                gardenNames,
                hasOtherAccounts,
                accountLabel,
            });
        },
    ),
    postDeleteRequest: route(
        '/delete-request',
        describeRoute({
            description: 'Request a deletion link for the selected account.',
            security: authSecurity,
        }),
        privateResponse,
        member,
        validator('json', account),
        async (context) => {
            const details = await currentAccount(
                context,
                context.req.valid('json').accountId,
            );
            if (!details) return context.json(changed, 409);
            if ('error' in details) return context.json(details, 409);
            const token = await createJwt(
                { sub: details.userId, accountId: details.accountId },
                '72h',
            );
            await sendEmail(accountDeletionMessage(details, token));
            return context.json({ success: true });
        },
    ),
    postDeletePreview: route(
        '/delete-preview',
        describeRoute({
            description:
                'Preview the scope of a deletion link without changing the account.',
        }),
        privateResponse,
        validateLink(link),
        async (context) => {
            const details = await linkAccount(context.req.valid('json').token);
            if (!details) return context.json(invalidLink, 400);
            if ('error' in details) return context.json(details, 409);
            const {
                gardenNames,
                hasOtherAccounts,
                accountLabel,
                gardenVersion,
            } = details;
            return context.json({
                gardenNames,
                hasOtherAccounts,
                accountLabel,
                gardenVersion,
            });
        },
    ),
    deleteRoot: route(
        '/',
        describeRoute({
            description:
                'Confirm account deletion using the emailed link and reviewed scope.',
        }),
        privateResponse,
        validateLink(linkWithScope),
        async (context) => {
            const { token, hasOtherAccounts, gardenVersion } =
                context.req.valid('json');
            const details = await linkAccount(token);
            if (!details) return context.json(invalidLink, 400);
            if ('error' in details) return context.json(details, 409);
            if (
                hasOtherAccounts !== details.hasOtherAccounts ||
                gardenVersion !== details.gardenVersion
            )
                return context.json(
                    {
                        code: 'changed',
                        error: new AccountDeletionScopeChangedError().message,
                    },
                    409,
                );
            const { accountId, userId } = details;
            const sameUser = (await sessionOwner(context)) === userId;
            try {
                const deletion = await deleteAccountWithDependencies(
                    accountId,
                    userId,
                    hasOtherAccounts,
                    gardenVersion,
                );
                if (!deletion) return context.json(invalidLink, 400);
                // Both queues were written in the transaction. External calls
                // start only after commit and can be retried independently.
                await Promise.all([
                    deleteAccountPreviews(deletion.previewPathnames ?? []),
                    processPostHogErasures(
                        deletion.deletedUser
                            ? [accountId, userId]
                            : [accountId],
                    ),
                ]);
                if (sameUser) {
                    if (deletion.deletedUser) {
                        await clearCookie(context);
                        clearRefreshCookie(context);
                    }
                    if (getCookie(context, accountCookieName) === accountId) {
                        deleteCookie(context, accountCookieName, {
                            domain: cookieDomain,
                        });
                    }
                }
                return context.json({
                    success: true,
                    deletedUser: deletion.deletedUser,
                });
            } catch (error) {
                if (error instanceof AccountDeletionScopeChangedError)
                    return context.json(
                        { code: 'changed', error: error.message },
                        409,
                    );
                if (error instanceof AccountDeletionRequiresReviewError)
                    return context.json(
                        { code: 'review', error: error.message },
                        409,
                    );
                if (error instanceof StripeCheckoutAttemptInProgressError)
                    return context.json(
                        {
                            code: 'review',
                            error: 'Prije brisanja računa dovrši ili otkaži plaćanje u tijeku.',
                        },
                        409,
                    );
                throw error;
            }
        },
    ),
};
export default accountDeletionRoutes;
