import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from '../http/apiRouteTestUtils';
import * as auth from './auth';
import { refreshTokenCookieName, sessionCookieName } from './sessionConfig';

test('claims and login hints stay private for signed-in and anonymous requests', async (t) => {
    const user = {
        id: randomUUID(),
        userName: 'user@example.test',
        role: 'user',
        accounts: [{ accountId: 'garden' }],
        isTemporary: false,
    };
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getUser: async () => user,
            doUseRefreshToken: async (token: string) =>
                token === 'current' ? { userId: user.id } : null,
            getLastUserLogin: async () => ({ loginType: 'google' }),
        },
    });
    t.mock.module(new URL('./auth.ts', import.meta.url), {
        exports: {
            ...auth,
            verifyAccessJwt: async () => ({
                result: {
                    payload: {
                        sub: user.id,
                        gredice: {
                            userName: user.userName,
                            role: user.role,
                            accountIds: ['garden'],
                        },
                    },
                },
            }),
        },
    });
    const { default: routes } = await import(
        '../../app/api/_handlers/authRoutes'
    );
    const app = apiTestApp(routes, '/api/auth');
    async function read(path: string, cookie?: string, status = 200) {
        const response = await app.request(`/api/auth/${path}`, {
            headers: cookie ? { cookie } : {},
        });
        assert.equal(response.status, status);
        assert.equal(
            response.headers.get('cache-control'),
            'private, no-store',
        );
        return response.json();
    }

    const claims = await read('current-claims', `${sessionCookieName}=current`);
    assert.equal(claims.id, user.id);
    assert.deepEqual(await read('current-claims', undefined, 401), {
        error: 'Unauthorized',
        returningUser: false,
    });
    assert.deepEqual(
        await read('last-login', `${refreshTokenCookieName}=current`),
        {
            provider: 'google',
        },
    );
    assert.deepEqual(
        await read('last-login', `${refreshTokenCookieName}=expired`),
        {
            provider: null,
        },
    );
    assert.deepEqual(await read('last-login'), { provider: null });
});
