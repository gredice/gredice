import 'server-only';

import { and, asc, eq, isNull } from 'drizzle-orm';
import {
    accountUsers,
    deliveryRequests,
    deliveryRunStops,
    deliveryRuns,
    operations,
    users,
} from '../schema';
import { storage } from '../storage';
import { getDeliveryRunExecutionProgress } from './deliveryRunsRepo';

// Normal users have random UUIDs. This reserved subject namespace only removes
// permissions. An email, claim, request parameter or device flag cannot opt in.
export function isDeliveryTestDriver(userId: string) {
    return userId.startsWith('delivery-test-');
}

export function deliveryTestDriverBinding(userId: string) {
    if (
        !/^delivery-test-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(
            userId,
        )
    ) {
        return null;
    }
    return { accountId: `${userId}-account`, runId: `${userId}-run` };
}

// An assignment must exist in storage. Never substitute destinations for
// missing data, and never let this identity read a live or reassigned route.
const publicPlaces = [
    { address: 'Zagrebački velesajam', latitude: 45.7774, longitude: 15.9821 },
    { address: 'Park Maksimir', latitude: 45.8216, longitude: 16.0174 },
];

export async function readDeliveryTestRoute(userId: string) {
    const binding = deliveryTestDriverBinding(userId);
    if (!binding) return null;
    const rows = await storage()
        .select({
            id: deliveryRunStops.id,
            sequence: deliveryRunStops.itinerarySequence,
            revision: deliveryRuns.routeRevision,
            state: deliveryRunStops.state,
            accountId: accountUsers.accountId,
            ownerId: operations.accountId,
            address: deliveryRunStops.formattedAddress,
            latitude: deliveryRunStops.latitude,
            longitude: deliveryRunStops.longitude,
            travelSeconds: deliveryRunStops.estimatedTravelSeconds,
            distanceMeters: deliveryRunStops.estimatedDistanceMeters,
        })
        .from(deliveryRuns)
        .innerJoin(users, eq(users.id, deliveryRuns.driverUserId))
        .innerJoin(accountUsers, eq(accountUsers.userId, users.id))
        .innerJoin(
            deliveryRunStops,
            eq(deliveryRunStops.runId, deliveryRuns.id),
        )
        .innerJoin(
            deliveryRequests,
            eq(deliveryRequests.id, deliveryRunStops.deliveryRequestId),
        )
        .innerJoin(operations, eq(operations.id, deliveryRequests.operationId))
        .where(
            and(
                eq(users.id, userId),
                eq(users.role, 'driver'),
                eq(deliveryRuns.id, binding.runId),
                eq(deliveryRuns.state, 'active'),
                isNull(deliveryRuns.rerouteRequiredAt),
            ),
        )
        .orderBy(asc(deliveryRunStops.itinerarySequence))
        .limit(publicPlaces.length + 1);

    if (rows.length !== publicPlaces.length) return null;
    for (const [index, row] of rows.entries()) {
        const place = publicPlaces[index];
        if (
            row.accountId !== binding.accountId ||
            row.ownerId !== binding.accountId ||
            row.state !== 'pending' ||
            row.sequence !== index + 1 ||
            row.address !== place.address ||
            row.latitude !== place.latitude ||
            row.longitude !== place.longitude ||
            (row.travelSeconds ?? 0) <= 0 ||
            (row.distanceMeters ?? 0) <= 0
        )
            return null;
    }
    const executionSteps = await getDeliveryRunExecutionProgress(binding.runId);
    if (
        executionSteps.length !== rows.length ||
        !executionSteps.every(
            (step, index) =>
                step.kind === 'delivery' &&
                step.itinerarySequence === index + 1 &&
                step.pickupConfirmed &&
                step.state === (index === 0 ? 'current' : 'upcoming') &&
                step.actionableStopIds.length === 1 &&
                step.actionableStopIds[0] === rows[index].id,
        )
    )
        return null;
    return {
        executionSteps,
        id: binding.runId,
        revision: rows[0].revision,
        stops: rows.map((row, index) => ({
            id: row.id,
            itinerarySequence: index + 1,
            formattedAddress: row.address,
            latitude: row.latitude,
            longitude: row.longitude,
            estimatedTravelSeconds: row.travelSeconds,
            estimatedDistanceMeters: row.distanceMeters,
            estimatedArrivalAt: null,
        })),
    };
}

export async function readDeliveryTestPhoneStops(userId: string) {
    const route = await readDeliveryTestRoute(userId);
    return (
        route?.stops.map((stop) => ({
            sequence: stop.itinerarySequence,
            address: stop.formattedAddress,
            minutes: Math.ceil((stop.estimatedTravelSeconds ?? 0) / 60),
        })) ?? []
    );
}
