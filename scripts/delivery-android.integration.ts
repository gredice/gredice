import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import routes from '../apps/api/app/api/_handlers/deliveryMobileRoutes';
import { verifyAccessJwt } from '../apps/api/lib/auth/auth';
import { deliveryNativeTokenResponseSchema } from '../apps/api/lib/delivery/deliveryMobileAuthContract';
import { deliveryMobileActiveRouteResponseSchema } from '../apps/api/lib/delivery/mobileActiveRouteContract';
import { apiTestApp } from '../apps/api/lib/http/apiRouteTestUtils';
import { getDeliveryDashboard } from '../apps/delivery/lib/deliveryDashboard';
import {
    accounts,
    accountUsers,
    createDeliveryNativeAuthorizationGrant,
    deliveryNativePkceChallenge,
    deliveryRunStops,
    deliveryRuns,
    getEligibleDeliveryNativeAccounts,
    readDeliveryTestPhoneStops,
    readDeliveryTestRoute,
    sql,
    storage,
} from '../packages/storage/src/index';
import { assertDisposableStorageTestDatabase } from '../packages/storage/tests/testDatabaseGuard';
import { seedReviewer } from './delivery-android-fixture';
import { checkReviewerSnapshot } from './delivery-play-reviewer.mjs';

const client = 'gredice-delivery-android';
const redirect = 'https://dostava.gredice.com/android/auth/callback';
const app = apiTestApp(routes);

test('disposable Android reviewer route, rotation, progress, disable, revoke and recovery', async () => {
    assertDisposableStorageTestDatabase();
    const { userId, accountId, ids, runId, addRequest } = await seedReviewer();
    const post = (path: string, fields: Record<string, string>) =>
        app.request(`/auth/${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: client, ...fields }),
        });
    const prepareExchange = async () => {
        const verifier = randomBytes(64).toString('base64url');
        const { code } = await createDeliveryNativeAuthorizationGrant({
            userId,
            accountId,
            clientId: client,
            redirectUri: redirect,
            codeChallenge: deliveryNativePkceChallenge(verifier),
        });
        return {
            grant_type: 'authorization_code',
            redirect_uri: redirect,
            code,
            code_verifier: verifier,
        };
    };
    const pair = async () => {
        const request = await prepareExchange();
        const response = await post('token', request);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal((await post('token', request)).status, 400);
        return deliveryNativeTokenResponseSchema.parse(await response.json());
    };
    const tokens = await pair();
    assert.ok(
        (await verifyAccessJwt(tokens.access_token)).error,
        'web audience must reject Android',
    );
    const read = (access: string, etag?: string) =>
        app.request('/active-route', {
            headers: {
                Authorization: `Bearer ${access}`,
                ...(etag && { 'If-None-Match': etag }),
            },
        });
    const first = await read(tokens.access_token);
    assert.equal(first.status, 200);
    const etag = first.headers.get('etag');
    assert.ok(etag);
    const body = await first.text();
    assert.ok(
        !body.includes('MUST_NEVER_PROJECT') &&
            !body.includes(userId) &&
            !body.includes(accountId),
    );
    const projection = deliveryMobileActiveRouteResponseSchema.parse(
        JSON.parse(body),
    );
    const { route } = projection;
    const reviewerCheck = async () =>
        checkReviewerSnapshot({
            dashboard: await getDeliveryDashboard({
                userId,
                accountId,
                role: 'driver',
            }),
            projection,
        });
    assert.equal(await reviewerCheck(), 'UNRESTRICTED_DRIVER');
    // Negative control. A normal driver can see dispatch outside their account.
    // The release check must stop even when the native route itself stays isolated.
    const otherAccountId = randomUUID();
    await storage().insert(accounts).values({ id: otherAccountId });
    await addRequest(otherAccountId, 3, 'SYNTHETIC_UNRELATED');
    assert.equal(await reviewerCheck(), 'DISPATCH_VISIBLE');
    const isolated = await read(tokens.access_token, etag);
    assert.equal(isolated.status, 304);
    assert.deepEqual(
        route?.stops.map((s) => s.address),
        ['Zagrebački velesajam', 'Park Maksimir'],
    );

    const refresh = (token: string) =>
        post('refresh', { grant_type: 'refresh_token', refresh_token: token });
    const rotated = await refresh(tokens.refresh_token);
    assert.equal(rotated.status, 200);
    const next = deliveryNativeTokenResponseSchema.parse(await rotated.json());
    assert.ok(next.refresh_token !== tokens.refresh_token);

    // Simulate phone-side progress strictly inside this disposable database.
    await storage()
        .update(deliveryRunStops)
        .set({ state: 'delivered', deliveredAt: new Date() })
        .where(sql`${deliveryRunStops.id} = ${ids[0]}`);
    const changed = await read(next.access_token, etag);
    assert.equal(changed.status, 200);
    const updated = deliveryMobileActiveRouteResponseSchema.parse(
        await changed.json(),
    );
    assert.equal(
        updated.route?.currentNavigationId,
        route?.stops[1].navigationId,
    );
    assert.equal(updated.route?.stops.length, 1);

    const pending = await prepareExchange();
    process.env.DELIVERY_ANDROID_AUTO_ENABLED = 'false';
    for (const response of [
        await post('token', pending),
        await read(next.access_token),
        await refresh(next.refresh_token),
    ]) {
        assert.equal(response.status, 503);
        assert.equal((await response.json()).code, 'ANDROID_AUTO_DISABLED');
    }
    assert.equal(
        (await post('revoke', { refresh_token: next.refresh_token })).status,
        204,
    );
    process.env.DELIVERY_ANDROID_AUTO_ENABLED = 'true';
    assert.equal((await refresh(next.refresh_token)).status, 401);
    const recovered = await pair();
    assert.equal((await read(recovered.access_token)).status, 200);
    await storage()
        .update(deliveryRuns)
        .set({ state: 'completed', completedAt: new Date() })
        .where(sql`${deliveryRuns.id} = ${runId}`);
    const empty = await read(recovered.access_token);
    assert.equal(empty.status, 200);
    assert.equal((await empty.json()).route, null);
});

test('restricted test driver reads only the stored two-stop assignment and loses access on drift', async () => {
    assertDisposableStorageTestDatabase();
    const { userId, accountId, ids, runId, addRequest } =
        await seedReviewer(true);
    const otherAccountId = randomUUID();
    await storage().insert(accounts).values({ id: otherAccountId });
    await addRequest(otherAccountId, 3, 'PRIVATE_DISPATCH_SENTINEL');
    await assert.rejects(
        getDeliveryDashboard({ userId, accountId, role: 'driver' }),
        /Forbidden/,
    );
    const phone = await readDeliveryTestRoute(userId);
    const phoneStops = await readDeliveryTestPhoneStops(userId);
    assert.deepEqual(phoneStops, [
        { sequence: 1, address: 'Zagrebački velesajam', minutes: 6 },
        { sequence: 2, address: 'Park Maksimir', minutes: 15 },
    ]);
    assert.ok(phone);
    assert.deepEqual(
        phone.stops.map((stop) => stop.formattedAddress),
        ['Zagrebački velesajam', 'Park Maksimir'],
    );
    assert.ok(!JSON.stringify(phone).includes('PRIVATE_DISPATCH_SENTINEL'));
    assert.equal((await getEligibleDeliveryNativeAccounts(userId)).length, 1);

    const verifier = randomBytes(64).toString('base64url');
    const grant = () =>
        createDeliveryNativeAuthorizationGrant({
            userId,
            accountId,
            clientId: client,
            redirectUri: redirect,
            codeChallenge: deliveryNativePkceChallenge(verifier),
        });
    const { code } = await grant();
    const post = (path: string, fields: Record<string, string>) =>
        app.request(`/auth/${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: client, ...fields }),
        });
    const exchange = await post('token', {
        grant_type: 'authorization_code',
        redirect_uri: redirect,
        code,
        code_verifier: verifier,
    });
    assert.equal(exchange.status, 200);
    const tokens = deliveryNativeTokenResponseSchema.parse(
        await exchange.json(),
    );
    const read = () =>
        app.request('/active-route', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
    const active = await read();
    assert.equal(active.status, 200);
    const projection = deliveryMobileActiveRouteResponseSchema.parse(
        await active.json(),
    );
    assert.deepEqual(
        projection.route?.stops.map((stop) => stop.address),
        phone.stops.map((stop) => stop.formattedAddress),
    );
    assert.ok(
        !JSON.stringify(projection).includes('PRIVATE_DISPATCH_SENTINEL'),
    );

    // Changing even one coordinate must hide the whole assignment on both surfaces.
    await storage()
        .update(deliveryRunStops)
        .set({ latitude: 0 })
        .where(sql`${deliveryRunStops.id} = ${ids[0]}`);
    assert.equal(await readDeliveryTestRoute(userId), null);
    assert.deepEqual(await readDeliveryTestPhoneStops(userId), []);
    assert.equal((await (await read()).json()).route, null);
    await storage()
        .update(deliveryRunStops)
        .set({ latitude: phone.stops[0].latitude })
        .where(sql`${deliveryRunStops.id} = ${ids[0]}`);
    assert.ok(await readDeliveryTestRoute(userId));
    await storage()
        .update(deliveryRuns)
        .set({ state: 'completed', completedAt: new Date() })
        .where(sql`${deliveryRuns.id} = ${runId}`);
    assert.equal(await readDeliveryTestRoute(userId), null);
    assert.deepEqual(await readDeliveryTestPhoneStops(userId), []);
    assert.equal((await (await read()).json()).route, null);
    await storage()
        .insert(accountUsers)
        .values({ userId, accountId: otherAccountId });
    assert.deepEqual(await getEligibleDeliveryNativeAccounts(userId), []);
    await assert.rejects(grant);
    assert.equal((await read()).status, 403);
    const refresh = await post('refresh', {
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
    });
    assert.equal(refresh.status, 403);
    assert.equal(
        (await post('revoke', { refresh_token: tokens.refresh_token })).status,
        204,
    );
});
