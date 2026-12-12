import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deliveryMobileActiveRouteResponseSchema } from '../apps/api/lib/delivery/mobileActiveRouteContract';
import {
    accounts,
    accountUsers,
    createDeliveryAddress,
    createEvent,
    DeliveryRequestStates,
    deliveryRequests,
    deliveryRunStops,
    deliveryRuns,
    deliveryTestDriverBinding,
    knownEvents,
    operations,
    pickupLocations,
    storage,
    timeSlots,
    users,
} from '../packages/storage/src/index';
import { assertDisposableStorageTestDatabase } from '../packages/storage/tests/testDatabaseGuard';

export async function seedReviewer(restricted = false) {
    assertDisposableStorageTestDatabase();
    // The test runner isolates this file in its own process. Never send test
    // rate-limit counters to a developer's configured deployment.
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.GREDICE_SILO_KV_REST_API_TOKEN;
    delete process.env.VERCEL_ENV;
    process.env.GREDICE_JWT_SIGN_SECRET = randomBytes(64).toString('base64');
    process.env.DELIVERY_ANDROID_AUTO_ENABLED = 'true';
    const db = storage();
    const userId = restricted ? `delivery-test-${randomUUID()}` : randomUUID();
    const binding = deliveryTestDriverBinding(userId);
    const accountId = binding?.accountId ?? randomUUID();
    const runId = binding?.runId ?? randomUUID();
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
