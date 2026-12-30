import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { expectedUserIdHeader } from '@gredice/js/currentUser';
import {
    accounts,
    accountUsers,
    closeStorage,
    getUser,
    storage,
    userLogins,
    users,
} from '@gredice/storage';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import routes from '../../app/api/_handlers/usersRoutes';
import { PATCH as patchCurrent } from '../../app/api/users/current/route';
import { createJwt } from '../auth/auth';

test('current and legacy routes only access the signed-in user and cannot redirect sign-in or deletion email', {
    skip: process.env.TEST_ENV !== '1' || !process.env.POSTGRES_URL,
}, async (t) => {
    if (
        process.env.GREDICE_CI_NETWORK_ISOLATION !== '1' ||
        process.env.POSTGRES_URL !==
            'postgresql://postgres@127.0.0.1:5432/gredice_ci'
    ) {
        assertDisposableStorageTestDatabase();
    }
    const env = process.env;
    t.after(async () => {
        process.env = env;
        await closeStorage();
    });
    process.env = {
        ...env,
        GREDICE_JWT_SIGN_SECRET: randomBytes(32).toString('base64'),
    };

    const db = storage();
    const accountId = randomUUID();
    const id = randomUUID();
    const userName = `${id}@example.test`;
    await db.insert(accounts).values({ id: accountId });
    await db
        .insert(users)
        .values({ id, userName, displayName: 'Ana', role: 'user' });
    await db.insert(accountUsers).values({ accountId, userId: id });
    await db.insert(userLogins).values({
        userId: id,
        loginType: 'password',
        loginId: userName,
        loginData: 'test',
    });
    const token = await createJwt(id, '1h');
    const headers = {
        Authorization: `Bearer ${token}`,
        'content-type': 'application/json',
    };
    const currentHeaders = { ...headers, [expectedUserIdHeader]: id };
    function patch(
        body: object,
        target = 'current',
        requestHeaders = target === 'current' ? currentHeaders : headers,
    ) {
        const init = {
            method: 'PATCH',
            headers: requestHeaders,
            body: JSON.stringify(body),
        };
        if (target === 'current') {
            return patchCurrent(
                new Request('http://localhost/api/users/current', init),
            );
        }
        return routes.patchByUserId.request(`/${target}`, init);
    }

    const otherId = randomUUID();
    await db.insert(users).values({
        id: otherId,
        userName: `${otherId}@example.test`,
        role: 'user',
        displayName: 'Una',
    });
    const forbidden = await patch({ displayName: 'Invalid' }, otherId);
    assert.equal(forbidden.status, 404);
    assert.equal((await getUser(otherId))?.displayName, 'Una');

    for (const staleHeaders of [
        headers,
        { ...headers, [expectedUserIdHeader]: otherId },
    ]) {
        const denied = await patch(
            { displayName: 'Stale tab' },
            'current',
            staleHeaders,
        );
        assert.equal(denied.status, 404);
        assert.equal((await getUser(id))?.displayName, 'Ana');
        const logins = await routes.getByUserIdLogins.request(
            '/current/logins',
            { headers: staleHeaders },
        );
        assert.equal(logins.status, 404);
        assert.deepEqual(await logins.json(), { error: 'User not found' });
    }

    for (const target of ['current', id]) {
        const result = await routes.getByUserIdLogins.request(
            `/${target}/logins`,
            { headers: target === 'current' ? currentHeaders : headers },
        );
        assert.equal(result.status, 200);
        assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
        const { items } = await result.json();
        assert.equal(items.length, 1);
        assert.equal(items[0].providerUserId, userName);
    }
    const otherLogins = await routes.getByUserIdLogins.request(
        `/${otherId}/logins`,
        { headers },
    );
    assert.equal(otherLogins.status, 404);

    const changed = await patch({
        userName: 'other@example.test',
        displayName: 'Invalid',
    });
    assert.equal(changed.status, 400);
    assert.equal((await getUser(id))?.displayName, 'Ana');
    const unchanged = await patch({ userName, displayName: 'Mila' }, id);
    assert.equal(unchanged.status, 200);
    assert.equal((await getUser(id))?.displayName, 'Mila');
    const omitted = await patch({ displayName: 'Marta' });
    assert.equal(omitted.status, 200);
    const updated = await getUser(id);
    assert.equal(updated?.displayName, 'Marta');
    assert.equal(updated?.userName, userName);
});

test('current profile aliases require authentication', async () => {
    const patch = await patchCurrent(
        new Request('http://localhost/api/users/current', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ displayName: 'Mila' }),
        }),
    );
    assert.equal(patch.status, 401);
    const logins = await routes.getByUserIdLogins.request('/current/logins');
    assert.equal(logins.status, 401);
});
