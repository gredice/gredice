import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import * as storage from '@gredice/storage';
import {
    accountCookieName,
    refreshTokenCookieName,
    sessionCookieName,
} from '../auth/sessionConfig';
import type { ApiRoute, MiddlewareHandler } from '../http/apiRoute';
import type { AuthVariables } from '../http/authValidator';

const userId = 'gardener';
const accountId = 'garden-account';
const email = 'gardener@example.test';
const gardenNames = ['Mali vrt'];
const gardenVersion = 'a'.repeat(64);
const accountLabel = '#garden-a';
const details = {
    gardenVersion,
    accountLabel,
    accountId,
    userId,
    email,
    gardenNames,
    hasOtherAccounts: false,
};
const review = {
    code: 'review',
    error: 'Uplate zahtijevaju pregled.',
} satisfies Awaited<ReturnType<typeof storage.getAccountDeletionDetails>>;
const base = 'https://api.gredice.test/api/accounts';

function clearedCookies(response: Response) {
    return response.headers
        .getSetCookie()
        .map((cookie) => {
            assert.match(cookie, /^[^=]+=; Max-Age=0;/);
            return cookie.split('=')[0];
        })
        .sort();
}

test('account deletion routes', async (t) => {
    const previousSecret = process.env.GREDICE_JWT_SIGN_SECRET;
    process.env.GREDICE_JWT_SIGN_SECRET = randomBytes(32).toString('base64');
    t.after(() => {
        if (previousSecret === undefined)
            delete process.env.GREDICE_JWT_SIGN_SECRET;
        else process.env.GREDICE_JWT_SIGN_SECRET = previousSecret;
    });

    const authorize: MiddlewareHandler<{ Variables: AuthVariables }> = async (
        context,
        next,
    ) => {
        const session = context.req.header('Authorization');
        if (!session) return context.text('Unauthorized', 401);
        context.set('authContext', {
            accountId,
            userId,
            user: {
                id: userId,
                role: 'user',
                accountIds: [accountId, 'other'],
                isTemporary: session === 'guest',
            },
        });
        await next();
    };
    t.mock.module(new URL('../http/authValidator.ts', import.meta.url), {
        exports: { authValidator: () => authorize },
    });
    const getDetails = t.mock.fn<typeof storage.getAccountDeletionDetails>(
        async (account, user) =>
            account === accountId && user === userId ? details : null,
    );
    const cleanup = t.mock.fn(async (_distinctIds: string[]) => {});
    const previews = t.mock.fn(async (_paths: string[]) => {});
    t.mock.module(new URL('./postHogErasure.ts', import.meta.url), {
        exports: { processPostHogErasures: cleanup },
    });
    t.mock.module(
        new URL('../garden/deleteAccountPreviews.ts', import.meta.url),
        {
            exports: { deleteAccountPreviews: previews },
        },
    );
    const remove = t.mock.fn<typeof storage.deleteAccountWithDependencies>(
        async (_account, _user, hasOthers) => ({
            deletedUser: !hasOthers,
            previewPathnames: ['day.webp', 'night.webp'],
        }),
    );
    const lookupRefresh = t.mock.fn(async (value: string) =>
        value === 'owned' ? { userId } : null,
    );
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getAccountDeletionDetails: getDetails,
            deleteAccountWithDependencies: remove,
            getRefreshTokenUserId: lookupRefresh,
        },
    });
    // Keep the real message builder, including its link and recipient. Template
    // rendering is covered by the transactional package outside react-server.
    t.mock.module(
        '@gredice/transactional/emails/Account/delete-confirmation.tsx',
        {
            exports: {
                default: ({ confirmLink }: { confirmLink: string }) => ({
                    confirmLink,
                }),
            },
        },
    );
    const send = t.mock.fn(
        async (_message: {
            to: string;
            template: { confirmLink: string };
            metadata: { accountId: string };
        }) => undefined,
    );
    t.mock.module('@gredice/email/acs', { exports: { sendEmail: send } });

    const { createJwt, verifyJwt } = await import('../auth/auth');
    const { GET, POST } = await import(
        '../../app/api/accounts/delete-request/route'
    );
    const { POST: preview } = await import(
        '../../app/api/accounts/delete-preview/route'
    );
    const { DELETE } = await import('../../app/api/accounts/route');

    async function request(
        handler: ApiRoute['handler'],
        path: string,
        method: string,
        body?: unknown,
        headers?: Record<string, string>,
    ) {
        const response = await handler(
            new Request(base + path, {
                method,
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify(body),
            }),
        );
        assert.equal(
            response.headers.get('Cache-Control'),
            'private, no-store',
        );
        return response;
    }
    const check = (id = accountId, authorization = 'member') =>
        request(GET, `/delete-request?accountId=${id}`, 'GET', undefined, {
            Authorization: authorization,
        });
    const start = (id = accountId, authorization = 'member') =>
        request(
            POST,
            '/delete-request',
            'POST',
            { accountId: id },
            { Authorization: authorization },
        );
    const inspect = (body: unknown) =>
        request(preview, '/delete-preview', 'POST', body);
    const confirm = (body: unknown, cookie = '') =>
        request(DELETE, '', 'DELETE', body, { Cookie: cookie });

    const payload = { sub: userId, accountId };
    const token = await createJwt(payload, '72h');
    const body = { token, hasOtherAccounts: false, gardenVersion };
    const session = await createJwt(userId, '15m');
    const selected = `${accountCookieName}=${accountId}`;
    const owner = `${sessionCookieName}=${session}; ${selected}`;
    const allCookies = [
        accountCookieName,
        refreshTokenCookieName,
        sessionCookieName,
    ].sort();

    await t.test(
        'only a current, signed-in, permanent account can request a link',
        async () => {
            for (const route of [check, start]) {
                assert.equal((await route(accountId, '')).status, 401);
                assert.equal((await route('')).status, 400);
                assert.equal((await route('other')).status, 409);
                assert.equal((await route(accountId, 'guest')).status, 409);
            }
            assert.equal(getDetails.mock.callCount(), 0);
            for (const route of [check, start]) {
                getDetails.mock.mockImplementationOnce(async () => review);
                const blocked = await route();
                assert.equal(blocked.status, 409);
                assert.deepEqual(await blocked.json(), review);
            }
            assert.equal(send.mock.callCount(), 0);
            assert.equal(remove.mock.callCount(), 0);
        },
    );

    await t.test(
        'eligibility remains bound to the selected account outside the URL',
        async () => {
            const get = (expected: string, path = '/delete-request') =>
                request(GET, path, 'GET', undefined, {
                    Authorization: 'member',
                    'x-gredice-expected-account-id': expected,
                });
            assert.equal((await get(accountId)).status, 200);
            assert.equal((await get('other')).status, 409);
            assert.equal((await get('')).status, 409);
            assert.equal(
                (await get(accountId, '/delete-request?accountId=other'))
                    .status,
                409,
            );
        },
    );

    await t.test(
        'the emailed 72-hour link opens a signed-out preview without exposing the address',
        async (testContext) => {
            testContext.mock.timers.enable({ apis: ['Date'], now: Date.now() });
            assert.deepEqual(await (await check()).json(), {
                email,
                accountLabel,
                gardenNames,
                hasOtherAccounts: false,
            });
            assert.equal(send.mock.callCount(), 0);
            assert.deepEqual(await (await start()).json(), { success: true });
            assert.equal(send.mock.callCount(), 1);
            const [message] = send.mock.calls[0].arguments;
            assert.equal(message.to, email);
            assert.deepEqual(message.metadata, { accountId });
            const link = new URL(message.template.confirmLink);
            assert.equal(link.pathname, '/racun/brisanje');
            assert.equal(link.search, '');
            const sentToken = new URLSearchParams(link.hash.slice(1)).get(
                'token',
            );
            assert.ok(sentToken);
            const { result } = await verifyJwt(sentToken);
            assert.equal(result?.payload.tokenUse, 'account_delete');
            assert.equal(result?.payload.sub, userId);
            assert.equal(result?.payload.accountId, accountId);
            assert.ok(result?.payload.exp && result.payload.iat);
            assert.equal(result.payload.exp - result.payload.iat, 72 * 60 * 60);
            const hour = 60 * 60 * 1000;
            testContext.mock.timers.tick(71 * hour);
            const response = await inspect({ token: sentToken });
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), {
                gardenVersion,
                accountLabel,
                gardenNames,
                hasOtherAccounts: false,
            });
            assert.deepEqual(clearedCookies(response), []);
            testContext.mock.timers.tick(2 * hour);
            assert.equal((await inspect({ token: sentToken })).status, 400);
            assert.equal(
                (await confirm({ ...body, token: sentToken })).status,
                400,
            );
            assert.equal(remove.mock.callCount(), 0);
        },
    );

    await t.test(
        'invalid JSON values, expired links and access tokens never reach deletion',
        async () => {
            const reads = getDetails.mock.callCount();
            for (const value of [
                '',
                42,
                'x'.repeat(4097),
                'invalid',
                session,
                await createJwt(payload, new Date(0)),
            ]) {
                for (const response of [
                    await inspect({ token: value }),
                    await confirm({ ...body, token: value }),
                ]) {
                    assert.equal(response.status, 400);
                    assert.deepEqual(Object.keys(await response.json()), [
                        'error',
                    ]);
                    assert.deepEqual(clearedCookies(response), []);
                }
            }
            for (const malformed of [
                { token },
                { token, hasOtherAccounts: 'false' },
            ]) {
                const response = await confirm(malformed);
                assert.equal(response.status, 400);
                assert.ok(!(await response.text()).includes(token));
            }
            assert.equal(getDetails.mock.callCount(), reads);
            const oldLink = await createJwt(
                { ...payload, sub: 'former-member' },
                '72h',
            );
            assert.equal((await inspect({ token: oldLink })).status, 400);
            assert.equal(
                (await confirm({ ...body, token: oldLink })).status,
                400,
            );
            assert.equal(remove.mock.callCount(), 0);
        },
    );

    await t.test(
        'scope and refund eligibility are rechecked at preview and confirmation',
        async () => {
            for (const route of [inspect, confirm]) {
                getDetails.mock.mockImplementationOnce(async () => review);
                const blocked = await route(body);
                assert.equal(blocked.status, 409);
                assert.deepEqual(await blocked.json(), review);
            }
            const changed = await confirm(
                { ...body, hasOtherAccounts: true },
                owner,
            );
            assert.equal(changed.status, 409);
            assert.equal((await changed.json()).code, 'changed');
            const addedGarden = await confirm(
                { ...body, gardenVersion: 'b'.repeat(64) },
                owner,
            );
            assert.equal(addedGarden.status, 409);
            assert.equal((await addedGarden.json()).code, 'changed');
            assert.equal(remove.mock.callCount(), 0);
            for (const error of [
                new storage.AccountDeletionRequiresReviewError(),
                new storage.StripeCheckoutAttemptInProgressError(42),
            ]) {
                remove.mock.mockImplementationOnce(async () => {
                    throw error;
                });
                const blocked = await confirm(body, owner);
                assert.equal(blocked.status, 409);
                assert.equal((await blocked.json()).code, 'review');
                assert.deepEqual(clearedCookies(blocked), []);
            }
            remove.mock.mockImplementationOnce(async () => undefined);
            const alreadyDeleted = await confirm(body, owner);
            assert.equal(alreadyDeleted.status, 400);
            assert.deepEqual(clearedCookies(alreadyDeleted), []);
        },
    );

    await t.test(
        'failed sending and failed deletion keep addresses and tokens out of diagnostics',
        async (testContext) => {
            const log = testContext.mock.method(console, 'error', () => {});
            const fail = async () => {
                throw new Error(`${email} ${token}`);
            };
            send.mock.mockImplementationOnce(fail);
            remove.mock.mockImplementationOnce(fail);
            for (const response of [
                await start(),
                await confirm(body, owner),
            ]) {
                assert.equal(response.status, 500);
                assert.equal(await response.text(), 'Internal Server Error');
                assert.deepEqual(clearedCookies(response), []);
            }
            assert.equal(log.mock.callCount(), 2);
            for (const { arguments: args } of log.mock.calls) {
                assert.equal(args.length, 2);
                assert.equal(args[0], 'Account deletion failed');
                assert.deepEqual(Object.keys(args[1]), ['path']);
                assert.ok(['/', '/delete-request'].includes(args[1].path));
            }
        },
    );

    await t.test(
        'deleting the last account clears only its owner’s session or refresh cookies',
        async () => {
            assert.equal(cleanup.mock.callCount(), 0);
            assert.equal(previews.mock.callCount(), 0);
            const unrelated = await createJwt('unrelated', '15m');
            const refresh = `${refreshTokenCookieName}=owned`;
            for (const cookie of [owner, `${refresh}; ${selected}`]) {
                const response = await confirm(body, cookie);
                assert.deepEqual(await response.json(), {
                    success: true,
                    deletedUser: true,
                });
                assert.deepEqual(cleanup.mock.calls.at(-1)?.arguments, [
                    [accountId, userId],
                ]);
                assert.deepEqual(previews.mock.calls.at(-1)?.arguments, [
                    ['day.webp', 'night.webp'],
                ]);
                assert.deepEqual(clearedCookies(response), allCookies);
                assert.deepEqual(remove.mock.calls.at(-1)?.arguments, [
                    accountId,
                    userId,
                    false,
                    gardenVersion,
                ]);
            }
            assert.deepEqual(lookupRefresh.mock.calls.at(-1)?.arguments, [
                'owned',
            ]);
            for (const cookie of [
                '',
                `${sessionCookieName}=${unrelated}; ${selected}; ${refresh}`,
            ]) {
                const response = await confirm(body, cookie);
                assert.equal(response.status, 200);
                assert.deepEqual(clearedCookies(response), []);
            }
        },
    );

    await t.test(
        'keeping another membership clears only an active selection of the removed account',
        async () => {
            for (const selectedId of [accountId, 'other']) {
                getDetails.mock.mockImplementationOnce(async () => ({
                    ...details,
                    hasOtherAccounts: true,
                }));
                const response = await confirm(
                    { ...body, hasOtherAccounts: true },
                    `${sessionCookieName}=${session}; ${accountCookieName}=${selectedId}`,
                );
                assert.deepEqual(await response.json(), {
                    success: true,
                    deletedUser: false,
                });
                assert.deepEqual(cleanup.mock.calls.at(-1)?.arguments, [
                    [accountId],
                ]);
                assert.deepEqual(
                    clearedCookies(response),
                    selectedId === accountId ? [accountCookieName] : [],
                );
                assert.deepEqual(remove.mock.calls.at(-1)?.arguments, [
                    accountId,
                    userId,
                    true,
                    gardenVersion,
                ]);
            }
        },
    );
});
