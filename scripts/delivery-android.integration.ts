import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
    createDeliveryAddress,
    createDeliveryNativeAuthorizationGrant,
    createEvent,
    DeliveryRequestStates,
    deliveryNativePkceChallenge,
    deliveryRequests,
    deliveryRunStops,
    deliveryRuns,
    knownEvents,
    operations,
    pickupLocations,
    sql,
    storage,
    timeSlots,
    users,
} from '../packages/storage/src/index';
import { assertDisposableStorageTestDatabase } from '../packages/storage/tests/testDatabaseGuard';
import { checkReviewerSnapshot } from './delivery-play-reviewer.mjs';

const client = 'gredice-delivery-android';
const redirect = 'https://dostava.gredice.com/android/auth/callback';
const app = apiTestApp(routes);

async function seedReviewer() {
    assertDisposableStorageTestDatabase();
    const db = storage();
    const userId = randomUUID();
    const accountId = randomUUID();
    const runId = randomUUID();
    await db.insert(users).values({
        id: userId,
        userName: `${userId}@example.test`,
        displayName: 'MUST_NEVER_PROJECT',
        role: 'driver',
    });
    await db.insert(accounts).values({ id: accountId });
    await db.insert(accountUsers).values({ userId, accountId });
    const [location] = await db
        .insert(pickupLocations)
        .values({
            name: 'Synthetic dispatch',
            street1: 'Testna 1',
            city: 'Zagreb',
            postalCode: '10000',
            countryCode: 'HR',
        })
        .returning();
    const [slot] = await db
        .insert(timeSlots)
        .values({
            locationId: location.id,
            type: 'delivery',
            startAt: new Date(),
            endAt: new Date(Date.now() + 7200000),
        })
        .returning();
    await db.insert(deliveryRuns).values({
        id: runId,
        driverUserId: userId,
        timeSlotId: slot.id,
        routeRevision: 1,
    });
    const fixture = deliveryMobileActiveRouteResponseSchema.parse(
        JSON.parse(
            readFileSync(
                new URL(
                    '../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json',
                    import.meta.url,
                ),
                'utf8',
            ),
        ),
    );
    assert.ok(fixture.route);
    const ids: number[] = [];
    async function addRequest(
        ownerId: string,
        sequence: number,
        address: string,
    ) {
        const [operation] = await db
            .insert(operations)
            .values({
                accountId: ownerId,
                entityId: sequence,
                entityTypeName: 'operation',
            })
            .returning();
        const addressId = await createDeliveryAddress({
            accountId: ownerId,
            label: 'Test',
            contactName: `Gredice test ${sequence}`,
            phone: '-',
            street1: address,
            city: 'Zagreb',
            postalCode: '10000',
            countryCode: 'HR',
        });
        const requestId = randomUUID();
        await db
            .insert(deliveryRequests)
            .values({ id: requestId, operationId: operation.id });
        await createEvent(
            knownEvents.delivery.requestCreatedV1(requestId, {
                operationId: operation.id,
                slotId: slot.id,
                mode: 'delivery',
                addressId,
                accountId: ownerId,
            }),
        );
        await createEvent(
            knownEvents.delivery.requestConfirmedV1(requestId, {
                status: DeliveryRequestStates.CONFIRMED,
            }),
        );
        return requestId;
    }
    for (const stop of fixture.route.stops) {
        const deliveryRequestId = await addRequest(
            accountId,
            stop.sequence,
            stop.address,
        );
        const [row] = await db
            .insert(deliveryRunStops)
            .values({
                runId,
                deliveryRequestId,
                sequence: stop.sequence,
                serviceDurationSeconds: 120,
                itinerarySequence: stop.sequence,
                formattedAddress: stop.address,
                latitude: stop.latitude,
                longitude: stop.longitude,
                estimatedTravelSeconds: stop.travelSeconds,
                estimatedDistanceMeters: stop.distanceMeters,
            })
            .returning();
        ids.push(row.id);
    }
    return { userId, accountId, runId, ids, addRequest };
}

test('disposable Android reviewer route, rotation, progress, disable, revoke and recovery', async () => {
    assertDisposableStorageTestDatabase();
    // The test runner isolates this file in its own process. Never send test
    // rate-limit counters to a developer's configured deployment.
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.GREDICE_SILO_KV_REST_API_TOKEN;
    delete process.env.VERCEL_ENV;
    process.env.GREDICE_JWT_SIGN_SECRET = randomBytes(64).toString('base64');
    process.env.DELIVERY_ANDROID_AUTO_ENABLED = 'true';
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
    assert.equal(await reviewerCheck(), 'SNAPSHOT_MATCH');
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
