import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    closeStorage,
    getUser,
    storage,
    users,
} from '@gredice/storage';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import routes from '../../app/api/_handlers/usersRoutes';
import { createJwt } from '../auth/auth';

test('profile updates cannot redirect sign-in or deletion email', {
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
    const token = await createJwt(id, '1h');
    function patch(body: object) {
        return routes.patchByUserId.request(`/${id}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${token}`,
                'content-type': 'application/json',
            },
            body: JSON.stringify(body),
        });
    }

    const changed = await patch({
        userName: 'other@example.test',
        displayName: 'Invalid',
    });
    assert.equal(changed.status, 400);
    assert.equal((await getUser(id))?.displayName, 'Ana');
    const unchanged = await patch({ userName, displayName: 'Mila' });
    assert.equal(unchanged.status, 200);
    assert.equal((await getUser(id))?.displayName, 'Mila');
    const omitted = await patch({ displayName: 'Marta' });
    assert.equal(omitted.status, 200);
    const updated = await getUser(id);
    assert.equal(updated?.displayName, 'Marta');
    assert.equal(updated?.userName, userName);
});
