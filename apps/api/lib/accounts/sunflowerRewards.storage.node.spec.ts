import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accountUsers,
    closeStorage,
    createAccount,
    deleteAccountWithDependencies,
    events,
    getSunflowers,
    storage,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import type { MiddlewareHandler } from '../http/apiRoute';
import type { AuthVariables } from '../http/authValidator';

test('daily claims serialize and a request authorized before deletion cannot recreate rewards', {
    skip: !process.env.GREDICE_TEST_DB_PROVIDER,
}, async (t) => {
    assertDisposableStorageTestDatabase();
    t.after(closeStorage);
    const accountId = await createAccount();
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: `${userId}@example.test`,
            role: 'user',
        });
    await storage().insert(accountUsers).values({ accountId, userId });

    let deleteAfterAuth = false;
    const authorize: MiddlewareHandler<{ Variables: AuthVariables }> = async (
        context,
        next,
    ) => {
        context.set('authContext', {
            accountId,
            userId,
            user: {
                id: userId,
                role: 'user',
                accountIds: [accountId],
                isTemporary: false,
            },
        });
        if (deleteAfterAuth) {
            await deleteAccountWithDependencies(accountId, userId, false);
        }
        await next();
    };
    t.mock.module(new URL('../http/authValidator.ts', import.meta.url), {
        exports: { authValidator: () => authorize },
    });
    const { POST } = await import(
        '../../app/api/accounts/current/sunflowers/daily/route'
    );
    const claim = () =>
        POST(
            new Request(
                'https://api.gredice.test/api/accounts/current/sunflowers/daily',
                { method: 'POST' },
            ),
        );
    const before = await getSunflowers(accountId);
    const claims = await Promise.all([claim(), claim()]);
    assert.deepEqual(
        claims.map(({ status }) => status),
        [200, 200],
    );
    assert.equal(await getSunflowers(accountId), before + 5);

    deleteAfterAuth = true;
    const late = await claim();
    assert.equal(late.status, 409);
    assert.equal(
        await storage().query.events.findFirst({
            where: eq(events.aggregateId, accountId),
        }),
        undefined,
    );
});
