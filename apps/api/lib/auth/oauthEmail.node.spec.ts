import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchUserInfo } from './oauth';

test('OAuth email verification requires the Google userinfo boolean claim', async (t) => {
    let claim: unknown;
    t.mock.method(globalThis, 'fetch', async () =>
        Response.json({
            id: 'provider-id',
            email: 'member@example.test',
            verified_email: claim,
        }),
    );
    for (claim of [undefined, false, 'true', true]) {
        const google = await fetchUserInfo('google', 'test');
        assert.equal(google.emailVerified, claim === true);
        const facebook = await fetchUserInfo('facebook', 'test');
        assert.equal(facebook.emailVerified, false);
    }
});
