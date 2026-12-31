import { randomUUID } from 'node:crypto';
import type { OperationData, PlantSortData } from '@gredice/directory-types';
import {
    and,
    asc,
    desc,
    eq,
    gte,
    inArray,
    isNull,
    lte,
    notExists,
    or,
    sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import 'server-only';
import {
    cacheScheduleRead,
    scheduleCacheKeys,
    scheduleCacheTtls,
} from '../cache/scheduleCache';
import { hasTimeSlotCloseDeadlinePassed } from '../helpers/timeSlotAutomation';
import {
    accounts,
    accountUsers,
    DeliveryRequestStates,
    deliveryAddresses,
    deliveryRequests,
    events,
    operations,
    pickupLocations,
    type SelectDeliveryRequest,
    type SelectRaisedBed,
    type SelectRaisedBedField,
    TimeSlotStatuses,
    timeSlots,
    users,
} from '../schema';
import { storage } from '../storage';
import { enqueueCheckoutDeliveryNotifications } from './checkoutNotificationOutboxRepo';
import { getDeliveryAddress } from './deliveryAddressesRepo';
import {
    acquireDeliveryDispatchLock,
    withDeliveryDispatchTransaction,
} from './deliveryDispatchRepo';
import {
    assertDeliveryRequestHasNoActiveAssignment,
    cancelActiveDeliveryRunAssignment,
} from './deliveryRunAssignmentsRepo';
import { getEntitiesFormatted, getEntityFormatted } from './entitiesRepo';
import {
    createEvent,
    type DeliveryRequestHandoffVerificationPayload,
    getAllEvents,
    knownEvents,
    knownEventTypes,
} from './eventsRepo';
import { getRaisedBed, getRaisedBedFieldsWithEvents } from './gardensRepo';
import { getHarvestTraceLinksForOperationIds } from './harvestTraceLinksRepo';
import { getOperationById, getOperationsByIds } from './operationsRepo';
import { getPickupLocation } from './pickupLocationsRepo';
import { closeTimeSlot, getTimeSlot } from './timeSlotsRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;
type DeliveryRequestInput = {
    operationId: number;
    slotId: number;
    mode: 'delivery' | 'pickup';
    addressId?: number;
    locationId?: number;
    notes?: string;
    accountId: string;
};
type DbEvent = Awaited<ReturnType<typeof getAllEvents>>[number];
type DeliveryTraceLink = Awaited<
    ReturnType<typeof getHarvestTraceLinksForOperationIds>
>[number];
type RaisedBedFieldWithEvents = Awaited<
    ReturnType<typeof getRaisedBedFieldsWithEvents>
>[number];
type DeliveryRaisedBedField = Partial<
    Pick<RaisedBedFieldWithEvents, 'plantCycles' | 'plantSortId'>
>;

export const DeliveryRequestFulfillmentErrorCodes = {
    NOT_FOUND: 'delivery-request-not-found',
    STATE_CONFLICT: 'delivery-request-state-conflict',
} as const;

export type DeliveryRequestFulfillmentErrorCode =
    (typeof DeliveryRequestFulfillmentErrorCodes)[keyof typeof DeliveryRequestFulfillmentErrorCodes];

export class DeliveryRequestFulfillmentError extends Error {
    override name = 'DeliveryRequestFulfillmentError';

    constructor(
        readonly code: DeliveryRequestFulfillmentErrorCode,
        message: string,
    ) {
        super(message);
    }
}

/** A cancelled or fulfilled request keeps the slot it had. */
export class DeliveryRequestSlotChangeError extends Error {
    override name = 'DeliveryRequestSlotChangeError';

    constructor(readonly state: 'cancelled' | 'fulfilled') {
        super(`Cannot change the slot of a ${state} delivery request`);
    }
}

export class CheckoutDeliveryRequestConflictError extends Error {
    override name = 'CheckoutDeliveryRequestConflictError';
}

// TODO: Should use types from union of payloads for delivery events
interface DeliveryEventData {
    slotId?: number;
    newSlotId?: number;
    addressId?: number;
    locationId?: number;
    mode?: 'delivery' | 'pickup';
    requestNotes?: string;
    deliveryNotes?: string;
    cancelReason?: string;
    accountId?: string;
    exceptionOutcome?: 'deferred' | 'failed' | 'cancelled';
    exceptionRetryable?: boolean;
}

export type DeliveryCustomerHandoffVerification =
    | 'verified'
    | 'no-label'
    | 'skipped'
    | 'not-recorded';

export type DeliveryCustomerHandoffReceipt = {
    fulfilledAt: Date;
    verification: DeliveryCustomerHandoffVerification;
};

const deliveryHandoffResults = new Set([
    'unverified',
    'scanned',
    'no-label',
    'missing',
    'skipped',
]);
const deliveryHandoffReasons = new Set([
    'scanner-unavailable',
    'label-unreadable',
    'manual-verification',
    'other-operational',
]);
const customerReceiptMaximumOfflineAgeMs = 36 * 60 * 60 * 1000;
const customerReceiptMaximumFutureSkewMs = 5 * 60 * 1000;

function customerFulfilledAt(event: DbEvent) {
    if (
        event.version !== 2 ||
        !event.data ||
        typeof event.data !== 'object' ||
        Array.isArray(event.data)
    ) {
        return event.createdAt;
    }

    const value = (event.data as Record<string, unknown>).fulfilledAt;
    if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
        return event.createdAt;
    }

    const fulfilledAt = new Date(value);
    const ageMs = event.createdAt.getTime() - fulfilledAt.getTime();
    return Number.isFinite(fulfilledAt.getTime()) &&
        ageMs <= customerReceiptMaximumOfflineAgeMs &&
        ageMs >= -customerReceiptMaximumFutureSkewMs
        ? fulfilledAt
        : event.createdAt;
}

function customerHandoffVerification(
    event: DbEvent,
): DeliveryCustomerHandoffVerification {
    if (
        event.version !== 2 ||
        !event.data ||
        typeof event.data !== 'object' ||
        Array.isArray(event.data)
    ) {
        return 'not-recorded';
    }

    const eventData = event.data as Record<string, unknown>;
    const handoff = eventData.handoffVerification;
    if (
        eventData.status !== DeliveryRequestStates.FULFILLED ||
        !handoff ||
        typeof handoff !== 'object' ||
        Array.isArray(handoff)
    ) {
        return 'not-recorded';
    }

    const value = handoff as Record<string, unknown>;
    const validTraceLinkId =
        value.traceLinkId === null ||
        (typeof value.traceLinkId === 'number' &&
            Number.isSafeInteger(value.traceLinkId) &&
            value.traceLinkId > 0);
    const hasValidVerifiedAt =
        typeof value.verifiedAt === 'string' &&
        value.verifiedAt.length > 0 &&
        value.verifiedAt.length <= 64 &&
        Number.isFinite(Date.parse(value.verifiedAt));
    const validVerifiedAt =
        value.verifiedAt === undefined || hasValidVerifiedAt;
    const validReason =
        value.reason === undefined ||
        (typeof value.reason === 'string' &&
            deliveryHandoffReasons.has(value.reason));
    const validResult =
        typeof value.result === 'string' &&
        deliveryHandoffResults.has(value.result);
    const validReasonForResult =
        value.result === 'skipped'
            ? typeof value.reason === 'string'
            : value.reason === undefined;
    const validEvidenceForResult =
        value.result === 'scanned'
            ? value.qrAvailable === true &&
              value.traceLinkId !== null &&
              hasValidVerifiedAt
            : value.result === 'unverified'
              ? value.verifiedAt === undefined
              : value.result === 'no-label'
                ? value.qrAvailable === false || hasValidVerifiedAt
                : value.result === 'missing' || value.result === 'skipped'
                  ? hasValidVerifiedAt
                  : false;

    if (
        value.version !== 1 ||
        typeof value.runId !== 'string' ||
        value.runId.trim().length === 0 ||
        value.runId.length > 200 ||
        typeof value.stopId !== 'number' ||
        !Number.isSafeInteger(value.stopId) ||
        value.stopId <= 0 ||
        typeof value.retryAttempt !== 'number' ||
        !Number.isSafeInteger(value.retryAttempt) ||
        value.retryAttempt < 0 ||
        typeof value.clientOperationId !== 'string' ||
        value.clientOperationId.trim().length === 0 ||
        value.clientOperationId.length > 200 ||
        !validTraceLinkId ||
        typeof value.qrAvailable !== 'boolean' ||
        (value.qrAvailable && value.traceLinkId === null) ||
        !validResult ||
        !validReason ||
        !validReasonForResult ||
        !validEvidenceForResult ||
        !validVerifiedAt
    ) {
        return 'not-recorded';
    }

    if (value.result === 'scanned') return 'verified';
    if (value.result === 'no-label') return 'no-label';
    if (value.result === 'skipped') return 'skipped';
    return 'not-recorded';
}

function parseDeliveryEventData(value: unknown): DeliveryEventData {
    if (!value || typeof value !== 'object') {
        return {};
    }

    const record = value as Record<string, unknown>;
    const data: DeliveryEventData = {};

    if (typeof record.slotId === 'number') {
        data.slotId = record.slotId;
    }
    if (typeof record.newSlotId === 'number') {
        data.newSlotId = record.newSlotId;
    }
    if (typeof record.addressId === 'number') {
        data.addressId = record.addressId;
    }
    if (typeof record.locationId === 'number') {
        data.locationId = record.locationId;
    }
    if (record.mode === 'delivery' || record.mode === 'pickup') {
        data.mode = record.mode;
    }
    if (typeof record.requestNotes === 'string') {
        data.requestNotes = record.requestNotes;
    }
    if (typeof record.deliveryNotes === 'string') {
        data.deliveryNotes = record.deliveryNotes;
    }
    if (typeof record.cancelReason === 'string') {
        data.cancelReason = record.cancelReason;
    }
    if (typeof record.accountId === 'string') {
        data.accountId = record.accountId;
    }
    if (
        record.outcome === 'deferred' ||
        record.outcome === 'failed' ||
        record.outcome === 'cancelled'
    ) {
        data.exceptionOutcome = record.outcome;
    }
    if (typeof record.retryable === 'boolean') {
        data.exceptionRetryable = record.retryable;
    }

    return data;
}

const deliveryRequestEventTypes = [
    knownEventTypes.delivery.requestCreated,
    knownEventTypes.delivery.requestCancelled,
    knownEventTypes.delivery.requestAddressChanged,
    knownEventTypes.delivery.requestConfirmed,
    knownEventTypes.delivery.requestPreparing,
    knownEventTypes.delivery.requestReady,
    knownEventTypes.delivery.requestFulfilled,
    knownEventTypes.delivery.requestExceptionRecorded,
    knownEventTypes.delivery.requestExceptionRecovered,
    knownEventTypes.delivery.requestSurveySent,
    knownEventTypes.delivery.requestSlotChanged,
    knownEventTypes.delivery.userCancelled,
];

export const deliveryDispatchEventTypes = [
    knownEventTypes.delivery.requestCreated,
    knownEventTypes.delivery.requestCancelled,
    knownEventTypes.delivery.requestAddressChanged,
    knownEventTypes.delivery.requestConfirmed,
    knownEventTypes.delivery.requestPreparing,
    knownEventTypes.delivery.requestReady,
    knownEventTypes.delivery.requestFulfilled,
    knownEventTypes.delivery.requestExceptionRecorded,
    knownEventTypes.delivery.requestExceptionRecovered,
    knownEventTypes.delivery.requestSlotChanged,
    knownEventTypes.delivery.userCancelled,
] as const;

const deliveryDispatchEventTypeSet = new Set<string>(
    deliveryDispatchEventTypes,
);
export async function getDeliveryDispatchRevision(
    db: DatabaseClient = storage(),
) {
    const [row] = await db
        .select({
            revision: sql<number>`coalesce(max(${events.id}), 0)`,
        })
        .from(events)
        .where(inArray(events.type, deliveryDispatchEventTypes));

    return Number(row?.revision ?? 0);
}

function getDeliveryRequestDispatchEventId(requestEvents: DbEvent[]) {
    let revision = 0;
    for (const event of requestEvents) {
        if (
            deliveryDispatchEventTypeSet.has(event.type) &&
            event.id > revision
        ) {
            revision = event.id;
        }
    }
    return revision;
}

interface DeliveryRequestStateProjection {
    state: string;
    slotId?: number;
    addressId?: number;
    locationId?: number;
    mode?: 'delivery' | 'pickup';
    cancelReason?: string;
    requestNotes?: string;
    deliveryNotes?: string;
    accountId?: string;
    surveySent: boolean;
    customerHandoffReceipt?: DeliveryCustomerHandoffReceipt;
    deliveryException?: {
        outcome: 'deferred' | 'failed' | 'cancelled';
        retryable: boolean;
        recordedAt: Date;
    };
}

export interface PendingDeliveryReadyEmailRequest {
    requestId: string;
    readyEventId: number;
    processedRecipients: string[];
}

function getDeliveryPlantSortId({
    traceLink,
    raisedBedField,
}: {
    traceLink?: DeliveryTraceLink;
    raisedBedField?: DeliveryRaisedBedField | null;
}): number | undefined {
    if (typeof traceLink?.plantSortId === 'number') {
        return traceLink.plantSortId;
    }

    if (typeof traceLink?.plantPlaceEventId === 'number') {
        const tracedCycle = raisedBedField?.plantCycles?.find(
            (cycle) => cycle.plantPlaceEventId === traceLink.plantPlaceEventId,
        );
        if (typeof tracedCycle?.plantSortId === 'number') {
            return tracedCycle.plantSortId;
        }
    }

    return typeof raisedBedField?.plantSortId === 'number'
        ? raisedBedField.plantSortId
        : undefined;
}

function getDeliveryTraceLink({
    operationId,
    raisedBedFieldId,
    traceLinksByOperationId,
    traceLinkCountsByOperationId,
    traceLinksByOperationAndFieldId,
}: {
    operationId: number;
    raisedBedFieldId?: number | null;
    traceLinksByOperationId: Map<number, DeliveryTraceLink>;
    traceLinkCountsByOperationId: Map<number, number>;
    traceLinksByOperationAndFieldId: Map<string, DeliveryTraceLink>;
}): DeliveryTraceLink | undefined {
    if (typeof raisedBedFieldId === 'number') {
        return (
            traceLinksByOperationAndFieldId.get(
                `${operationId}:${raisedBedFieldId}`,
            ) ??
            (traceLinkCountsByOperationId.get(operationId) === 1
                ? traceLinksByOperationId.get(operationId)
                : undefined)
        );
    }

    return traceLinkCountsByOperationId.get(operationId) === 1
        ? traceLinksByOperationId.get(operationId)
        : undefined;
}

function reconstructDeliveryRequestState(
    requestCreatedAt: Date,
    requestEvents: DbEvent[],
): DeliveryRequestStateProjection {
    let state: string = DeliveryRequestStates.PENDING;
    let slotId: number | undefined;
    let addressId: number | undefined;
    let locationId: number | undefined;
    let mode: 'delivery' | 'pickup' | undefined;
    let cancelReason: string | undefined;
    let requestNotes: string | undefined;
    let deliveryNotes: string | undefined;
    let accountId: string | undefined;
    let surveySent = false;
    let customerHandoffReceipt: DeliveryCustomerHandoffReceipt | undefined;
    let deliveryException:
        | {
              outcome: 'deferred' | 'failed' | 'cancelled';
              retryable: boolean;
              recordedAt: Date;
          }
        | undefined;

    const asNumber = (value: unknown): number | undefined => {
        if (typeof value === 'number') return value;
        if (typeof value === 'string' && value !== '' && /^-?\d+$/.test(value))
            return Number(value);
        return undefined;
    };

    const asString = (value: unknown): string | undefined =>
        typeof value === 'string' ? value : undefined;

    const asMode = (value: unknown): 'delivery' | 'pickup' | undefined =>
        value === 'delivery' || value === 'pickup'
            ? (value as 'delivery' | 'pickup')
            : undefined;

    for (const event of requestEvents) {
        if (event.createdAt.getTime() < requestCreatedAt.getTime() - 5000) {
            continue;
        }

        const data = parseDeliveryEventData(event.data);

        if (event.type === knownEventTypes.delivery.requestCreated) {
            slotId = asNumber(data.slotId);
            addressId = asNumber(data.addressId);
            locationId = asNumber(data.locationId);
            mode = asMode(data.mode);
            requestNotes = asString(data.requestNotes);
            state = DeliveryRequestStates.PENDING;
            accountId = asString(data.accountId);
            customerHandoffReceipt = undefined;
        } else if (
            event.type === knownEventTypes.delivery.requestAddressChanged
        ) {
            addressId = asNumber(data.addressId);
            locationId = asNumber(data.locationId);
            mode = asMode(data.mode);
            requestNotes = asString(data.requestNotes);
        } else if (event.type === knownEventTypes.delivery.requestConfirmed) {
            state = DeliveryRequestStates.CONFIRMED;
            cancelReason = undefined;
            deliveryException = undefined;
            customerHandoffReceipt = undefined;
        } else if (event.type === knownEventTypes.delivery.requestPreparing) {
            state = DeliveryRequestStates.PREPARING;
            cancelReason = undefined;
            deliveryException = undefined;
            customerHandoffReceipt = undefined;
        } else if (event.type === knownEventTypes.delivery.requestReady) {
            state = DeliveryRequestStates.READY;
            cancelReason = undefined;
            deliveryException = undefined;
            customerHandoffReceipt = undefined;
        } else if (event.type === knownEventTypes.delivery.requestFulfilled) {
            state = DeliveryRequestStates.FULFILLED;
            cancelReason = undefined;
            deliveryException = undefined;
            deliveryNotes = data.deliveryNotes ?? deliveryNotes;
            customerHandoffReceipt = {
                fulfilledAt: customerFulfilledAt(event),
                verification: customerHandoffVerification(event),
            };
        } else if (
            event.type === knownEventTypes.delivery.requestExceptionRecorded &&
            data.exceptionOutcome &&
            state !== DeliveryRequestStates.FULFILLED &&
            state !== DeliveryRequestStates.CANCELLED
        ) {
            state = data.exceptionOutcome;
            deliveryException = {
                outcome: data.exceptionOutcome,
                retryable:
                    data.exceptionOutcome === 'deferred' &&
                    data.exceptionRetryable === true,
                // Use the server-created audit timestamp. The event payload's
                // occurredAt value originates on the driver's device and must
                // not define public pickup policy deadlines.
                recordedAt: event.createdAt,
            };
        } else if (
            event.type === knownEventTypes.delivery.requestExceptionRecovered &&
            (state === DeliveryRequestStates.DEFERRED ||
                state === DeliveryRequestStates.FAILED)
        ) {
            state = DeliveryRequestStates.READY;
            cancelReason = undefined;
            deliveryException = undefined;
        } else if (event.type === knownEventTypes.delivery.requestSlotChanged) {
            slotId = asNumber(data.newSlotId);
        } else if (event.type === knownEventTypes.delivery.userCancelled) {
            state = DeliveryRequestStates.CANCELLED;
            deliveryException = undefined;
            customerHandoffReceipt = undefined;
        } else if (event.type === knownEventTypes.delivery.requestCancelled) {
            state = DeliveryRequestStates.CANCELLED;
            cancelReason = asString(data.cancelReason);
            deliveryException = undefined;
            customerHandoffReceipt = undefined;
        } else if (event.type === knownEventTypes.delivery.requestSurveySent) {
            surveySent = true;
        }
    }

    return {
        state,
        slotId,
        addressId,
        locationId,
        mode,
        cancelReason,
        requestNotes,
        deliveryNotes,
        accountId,
        surveySent,
        customerHandoffReceipt,
        deliveryException,
    };
}

function groupEventsByAggregateId(requestEvents: DbEvent[]) {
    const eventsByAggregateId = new Map<string, DbEvent[]>();

    for (const event of requestEvents) {
        const aggregateEvents = eventsByAggregateId.get(event.aggregateId);
        if (aggregateEvents) {
            aggregateEvents.push(event);
        } else {
            eventsByAggregateId.set(event.aggregateId, [event]);
        }
    }

    return eventsByAggregateId;
}

async function getDeliveryRequestWhereConditions(
    accountId?: string,
    fromDate?: Date,
    toDate?: Date,
) {
    const whereConditions = [];

    if (accountId) {
        const operationRows = await storage().query.operations.findMany({
            columns: {
                id: true,
            },
            where: and(
                eq(operations.accountId, accountId),
                eq(operations.isDeleted, false),
            ),
        });

        const operationIds = operationRows.map((operation) => operation.id);
        if (operationIds.length === 0) {
            return null;
        }

        whereConditions.push(
            inArray(deliveryRequests.operationId, operationIds),
        );
    }

    if (fromDate) {
        whereConditions.push(gte(deliveryRequests.createdAt, fromDate));
    }

    if (toDate) {
        whereConditions.push(lte(deliveryRequests.createdAt, toDate));
    }

    return whereConditions;
}

async function reconstructDeliveryRequestRows<
    TRequest extends {
        id: string;
        operationId: number;
        createdAt: Date;
        updatedAt: Date;
    },
>(requests: TRequest[], accountIdsByOperationId: ReadonlyMap<number, string>) {
    if (requests.length === 0) {
        return [];
    }

    const requestEvents = await getAllEvents(
        deliveryRequestEventTypes,
        requests.map((request) => request.id),
    );
    const eventsByAggregateId = groupEventsByAggregateId(requestEvents);
    const reconstructedRows = requests.map((request) => {
        const aggregateEvents = eventsByAggregateId.get(request.id) ?? [];
        const projection = reconstructDeliveryRequestState(
            request.createdAt,
            aggregateEvents,
        );

        return {
            request,
            projection,
            routeRevision: getDeliveryRequestDispatchEventId(aggregateEvents),
        };
    });

    const slotIds = Array.from(
        new Set(
            reconstructedRows
                .map((row) => row.projection.slotId)
                .filter((id): id is number => id !== undefined),
        ),
    );
    const addressIds = Array.from(
        new Set(
            reconstructedRows
                .map((row) => row.projection.addressId)
                .filter((id): id is number => id !== undefined),
        ),
    );
    const locationIds = Array.from(
        new Set(
            reconstructedRows
                .map((row) => row.projection.locationId)
                .filter((id): id is number => id !== undefined),
        ),
    );

    const [slots, addresses, locations] = await Promise.all([
        slotIds.length > 0
            ? storage().query.timeSlots.findMany({
                  where: inArray(timeSlots.id, slotIds),
                  with: {
                      location: true,
                  },
              })
            : Promise.resolve([]),
        addressIds.length > 0
            ? storage().query.deliveryAddresses.findMany({
                  where: and(
                      inArray(deliveryAddresses.id, addressIds),
                      isNull(deliveryAddresses.deletedAt),
                  ),
              })
            : Promise.resolve([]),
        locationIds.length > 0
            ? storage().query.pickupLocations.findMany({
                  where: inArray(pickupLocations.id, locationIds),
              })
            : Promise.resolve([]),
    ]);

    const slotsById = new Map(slots.map((slot) => [slot.id, slot]));
    const addressesById = new Map(
        addresses.map((address) => [address.id, address]),
    );
    const locationsById = new Map(
        locations.map((location) => [location.id, location]),
    );

    return reconstructedRows.map((row) => {
        const accountId = accountIdsByOperationId.get(row.request.operationId);
        const address = row.projection.addressId
            ? addressesById.get(row.projection.addressId)
            : undefined;

        return {
            ...row,
            accountId,
            slot: row.projection.slotId
                ? slotsById.get(row.projection.slotId)
                : undefined,
            address:
                accountId && address?.accountId === accountId
                    ? address
                    : undefined,
            location: row.projection.locationId
                ? locationsById.get(row.projection.locationId)
                : undefined,
        };
    });
}

export type DeliveryRequestDispatchSnapshot = {
    deliveryRequestId: string;
    state: string;
    mode?: 'delivery' | 'pickup';
    requestDispatchEventId: number;
    address?: {
        id: number;
        updatedAt: Date;
        deletedAt: Date | null;
        label: string;
        contactName: string;
        phone: string;
        street1: string;
        street2: string | null;
        city: string;
        postalCode: string;
        countryCode: string;
    };
    slot?: {
        id: number;
        updatedAt: Date;
        locationId: number;
        startAt: Date;
        endAt: Date;
    };
    pickupLocation?: {
        id: number;
        updatedAt: Date;
        name: string;
        street1: string;
        street2: string | null;
        city: string;
        postalCode: string;
        countryCode: string;
    };
};

export async function getDeliveryRequestDispatchSnapshots(
    requestIds: string[],
    db: DatabaseClient = storage(),
): Promise<DeliveryRequestDispatchSnapshot[]> {
    const uniqueRequestIds = Array.from(new Set(requestIds)).sort();
    if (uniqueRequestIds.length === 0) return [];

    const requestRows = await db.query.deliveryRequests.findMany({
        where: inArray(deliveryRequests.id, uniqueRequestIds),
        orderBy: [asc(deliveryRequests.id)],
    });
    const requestEvents = await getAllEvents(
        [...deliveryDispatchEventTypes],
        uniqueRequestIds,
        { db },
    );
    const eventsByRequestId = groupEventsByAggregateId(requestEvents);
    const projections = requestRows.map((request) => {
        const aggregateEvents = eventsByRequestId.get(request.id) ?? [];
        return {
            request,
            projection: reconstructDeliveryRequestState(
                request.createdAt,
                aggregateEvents,
            ),
            requestDispatchEventId:
                getDeliveryRequestDispatchEventId(aggregateEvents),
        };
    });
    const addressIds = Array.from(
        new Set(
            projections.flatMap(({ projection }) =>
                projection.addressId ? [projection.addressId] : [],
            ),
        ),
    );
    const slotIds = Array.from(
        new Set(
            projections.flatMap(({ projection }) =>
                projection.slotId ? [projection.slotId] : [],
            ),
        ),
    );
    const [addressRows, slotRows] = await Promise.all([
        addressIds.length > 0
            ? db.query.deliveryAddresses.findMany({
                  where: inArray(deliveryAddresses.id, addressIds),
              })
            : Promise.resolve([]),
        slotIds.length > 0
            ? db.query.timeSlots.findMany({
                  where: inArray(timeSlots.id, slotIds),
              })
            : Promise.resolve([]),
    ]);
    const pickupLocationIds = Array.from(
        new Set(slotRows.map((slot) => slot.locationId)),
    );
    const pickupLocationRows =
        pickupLocationIds.length > 0
            ? await db.query.pickupLocations.findMany({
                  where: inArray(pickupLocations.id, pickupLocationIds),
              })
            : [];
    const addressesById = new Map(
        addressRows.map((address) => [address.id, address]),
    );
    const slotsById = new Map(slotRows.map((slot) => [slot.id, slot]));
    const pickupLocationsById = new Map(
        pickupLocationRows.map((location) => [location.id, location]),
    );

    return projections.map(
        ({ request, projection, requestDispatchEventId }) => {
            const address = projection.addressId
                ? addressesById.get(projection.addressId)
                : undefined;
            const slot = projection.slotId
                ? slotsById.get(projection.slotId)
                : undefined;
            const pickupLocation = slot
                ? pickupLocationsById.get(slot.locationId)
                : undefined;
            return {
                deliveryRequestId: request.id,
                state: projection.state,
                mode: projection.mode,
                requestDispatchEventId,
                address,
                slot,
                pickupLocation,
            };
        },
    );
}

function getOperationAccountIds(
    requests: Array<{
        operationId: number;
        operation?: {
            accountId: string | null;
        } | null;
    }>,
) {
    const accountIds = new Map<number, string>();
    for (const request of requests) {
        if (request.operation?.accountId) {
            accountIds.set(request.operationId, request.operation.accountId);
        }
    }
    return accountIds;
}

function filterDeliveryRequestRows<
    TRow extends {
        request: {
            createdAt: Date;
        };
        projection: {
            state: string;
        };
        slot?: {
            id: number;
        };
    },
>(
    rows: TRow[],
    filters: {
        state?: string;
        slotId?: number;
        fromDate?: Date;
        toDate?: Date;
    },
) {
    return rows.filter((row) => {
        if (filters.state && row.projection.state !== filters.state) {
            return false;
        }

        if (filters.slotId && row.slot?.id !== filters.slotId) {
            return false;
        }

        if (filters.fromDate && row.request.createdAt < filters.fromDate) {
            return false;
        }

        if (filters.toDate && row.request.createdAt > filters.toDate) {
            return false;
        }

        return true;
    });
}

// Business state projection interface
export type DeliveryRequestWithEvents = Awaited<
    ReturnType<typeof reconstructDeliveryRequestFromEvents>
>;

export type DeliveryRequestCore = Awaited<
    ReturnType<typeof reconstructDeliveryRequestCore>
>;

// Business state and ownership read entirely through `db`, so dispatch
// transactions can load a request without leaving their transaction.
async function reconstructDeliveryRequestCore(
    request: SelectDeliveryRequest,
    events: DbEvent[],
    db: DatabaseClient,
) {
    const {
        state,
        slotId,
        addressId,
        locationId,
        mode,
        cancelReason,
        requestNotes,
        deliveryNotes,
        customerHandoffReceipt,
        deliveryException,
        surveySent,
    } = reconstructDeliveryRequestState(request.createdAt, events);

    const operation = await getOperationById(request.operationId, db);
    if (!operation.accountId) {
        throw new Error('Delivery request owner not found');
    }
    const accountId = operation.accountId;

    // The operation owner is authoritative for request ownership. Event data
    // is historical input and must not grant access to another account.
    const [slot, address, location] = await Promise.all([
        slotId ? getTimeSlot(slotId, db) : undefined,
        addressId ? getDeliveryAddress(addressId, accountId, db) : undefined,
        locationId ? getPickupLocation(locationId, db) : undefined,
    ]);

    return {
        id: request.id,
        operationId: request.operationId,
        operation,
        state,
        slot,
        address,
        location,
        mode,
        cancelReason,
        requestNotes,
        deliveryNotes,
        customerHandoffReceipt,
        deliveryException,
        surveySent,
        routeRevision: getDeliveryRequestDispatchEventId(events),
        createdAt: request.createdAt,
        updatedAt: request.updatedAt,
        accountId,
    };
}

// Helper function to reconstruct business state from events
async function reconstructDeliveryRequestFromEvents(
    request: SelectDeliveryRequest,
    events: DbEvent[],
) {
    const core = await reconstructDeliveryRequestCore(
        request,
        events,
        storage(),
    );
    const { operation } = core;

    const [operationEntity, raisedBed, fields, traceLinks] = await Promise.all([
        operation?.entityId
            ? getEntityFormatted<OperationData>(operation.entityId).catch(
                  (error) => {
                      console.error('Failed to fetch operation entity:', error);
                      return null;
                  },
              )
            : null,
        operation?.raisedBedId
            ? getRaisedBed(operation.raisedBedId).catch((error) => {
                  console.error('Failed to fetch raised bed:', error);
                  return null;
              })
            : null,
        operation?.raisedBedId && operation?.raisedBedFieldId
            ? getRaisedBedFieldsWithEvents(operation.raisedBedId).catch(
                  (error) => {
                      console.error(
                          'Failed to fetch raised bed fields:',
                          error,
                      );
                      return [];
                  },
              )
            : [],
        getHarvestTraceLinksForOperationIds([request.operationId]).catch(
            (error) => {
                console.error('Failed to fetch harvest trace links:', error);
                return [];
            },
        ),
    ]);

    const raisedBedField =
        fields.length > 0 && operation?.raisedBedFieldId
            ? fields.find((f) => f.id === operation.raisedBedFieldId)
            : null;
    const traceLinksByOperationId = new Map(
        traceLinks.map((link) => [link.harvestOperationId, link]),
    );
    const traceLinkCountsByOperationId = new Map<number, number>();
    for (const link of traceLinks) {
        traceLinkCountsByOperationId.set(
            link.harvestOperationId,
            (traceLinkCountsByOperationId.get(link.harvestOperationId) ?? 0) +
                1,
        );
    }
    const traceLinksByOperationAndFieldId = new Map(
        traceLinks.map((link) => [
            `${link.harvestOperationId}:${link.raisedBedFieldId}`,
            link,
        ]),
    );
    const traceLink = getDeliveryTraceLink({
        operationId: request.operationId,
        raisedBedFieldId: operation?.raisedBedFieldId,
        traceLinksByOperationId,
        traceLinkCountsByOperationId,
        traceLinksByOperationAndFieldId,
    });
    const plantSortId = getDeliveryPlantSortId({
        traceLink,
        raisedBedField,
    });
    let plantSort: PlantSortData | null = null;
    if (typeof plantSortId === 'number') {
        try {
            const plantSortEntity =
                await getEntityFormatted<PlantSortData>(plantSortId);
            if (plantSortEntity) {
                plantSort = plantSortEntity;
            }
        } catch (error) {
            console.error('Failed to fetch plantSort info:', error);
        }
    }

    return {
        ...core,
        operationData: operationEntity,
        raisedBed,
        raisedBedField,
        plantSort,
        trace: traceLink
            ? {
                  id: traceLink.id,
                  publicToken: traceLink.publicToken,
                  publicPath: traceLink.publicPath,
              }
            : null,
    };
}

export async function getDeliveryRequestsSummary(
    accountId?: string,
    state?: string,
    slotId?: number,
    fromDate?: Date,
    toDate?: Date,
) {
    return cacheScheduleRead(
        scheduleCacheKeys.deliveryRequestsSummary({
            accountId,
            state,
            slotId,
            fromDate,
            toDate,
        }),
        () =>
            getDeliveryRequestsSummaryUncached(
                accountId,
                state,
                slotId,
                fromDate,
                toDate,
            ),
        scheduleCacheTtls.deliveryRequestsSummary,
    );
}

async function getDeliveryRequestsSummaryUncached(
    accountId?: string,
    state?: string,
    slotId?: number,
    fromDate?: Date,
    toDate?: Date,
) {
    const whereConditions = await getDeliveryRequestWhereConditions(
        accountId,
        fromDate,
        toDate,
    );
    if (whereConditions === null) {
        return [];
    }

    const requests = await storage().query.deliveryRequests.findMany({
        where: whereConditions.length > 0 ? and(...whereConditions) : undefined,
        orderBy: [desc(deliveryRequests.createdAt)],
        with: {
            operation: {
                columns: {
                    accountId: true,
                },
            },
        },
    });
    const reconstructedRows = await reconstructDeliveryRequestRows(
        requests,
        getOperationAccountIds(requests),
    );
    const filteredRows = filterDeliveryRequestRows(reconstructedRows, {
        state,
        slotId,
        fromDate,
        toDate,
    });

    return filteredRows.map(
        ({ request, projection, accountId, slot, address, location }) => ({
            id: request.id,
            operationId: request.operationId,
            state: projection.state,
            slot,
            address,
            location,
            mode: projection.mode,
            cancelReason: projection.cancelReason,
            deliveryException: projection.deliveryException,
            requestNotes: projection.requestNotes,
            deliveryNotes: projection.deliveryNotes,
            customerHandoffReceipt: projection.customerHandoffReceipt,
            surveySent: projection.surveySent,
            createdAt: request.createdAt,
            updatedAt: request.updatedAt,
            accountId,
        }),
    );
}

// Get delivery requests with business state reconstructed from events
export async function getDeliveryRequestsWithEvents(
    accountId?: string,
    state?: string,
    slotId?: number,
    fromDate?: Date,
    toDate?: Date,
) {
    const whereConditions = await getDeliveryRequestWhereConditions(
        accountId,
        fromDate,
        toDate,
    );
    if (whereConditions === null) {
        return [];
    }

    const requests = await storage().query.deliveryRequests.findMany({
        where: whereConditions.length > 0 ? and(...whereConditions) : undefined,
        orderBy: [desc(deliveryRequests.createdAt)],
        with: {
            operation: {
                with: {
                    raisedBed: true,
                    raisedBedField: true,
                },
            },
        },
    });
    const reconstructedRows = await reconstructDeliveryRequestRows(
        requests,
        getOperationAccountIds(requests),
    );
    const filteredRows = filterDeliveryRequestRows(reconstructedRows, {
        state,
        slotId,
        fromDate,
        toDate,
    });

    return hydrateDeliveryRequestRows(filteredRows);
}

type CustomerDeliveryRequestPosition = { createdAt: string; id: string };

export async function listCustomerDeliveryRequestsPage(
    accountId: string,
    page: { limit: number; after?: CustomerDeliveryRequestPosition },
) {
    const db = storage();
    let after = page.after;
    const validRows: Awaited<ReturnType<typeof loadRows>> = [];

    function queryRows(
        after: CustomerDeliveryRequestPosition | undefined,
        limit: number,
    ) {
        return db.query.deliveryRequests.findMany({
            extras: {
                cursorCreatedAt:
                    sql<string>`to_char(${deliveryRequests.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                        'cursor_created_at',
                    ),
            },
            where: and(
                inArray(
                    deliveryRequests.operationId,
                    db
                        .select({ id: operations.id })
                        .from(operations)
                        .where(
                            and(
                                eq(operations.accountId, accountId),
                                eq(operations.isDeleted, false),
                            ),
                        ),
                ),
                after
                    ? sql`(${deliveryRequests.createdAt}, ${deliveryRequests.id}) < (${after.createdAt}::timestamp, ${after.id})`
                    : undefined,
            ),
            orderBy: [
                desc(deliveryRequests.createdAt),
                desc(deliveryRequests.id),
            ],
            with: {
                operation: { with: { raisedBed: true, raisedBedField: true } },
            },
            limit,
        });
    }

    async function loadRows(requests: Awaited<ReturnType<typeof queryRows>>) {
        return reconstructDeliveryRequestRows(
            requests,
            getOperationAccountIds(requests),
        );
    }

    while (validRows.length < page.limit) {
        const batchLimit = page.limit - validRows.length;
        const requests = await queryRows(after, batchLimit);
        if (!requests.length) break;
        const rows = await loadRows(requests);
        validRows.push(
            ...rows.filter(
                ({ projection }) =>
                    projection.mode === 'delivery' ||
                    projection.mode === 'pickup',
            ),
        );
        if (requests.length < batchLimit) break;
        const last = requests.at(-1);
        if (!last) break;
        after = { createdAt: last.cursorCreatedAt, id: last.id };
    }

    const hydrated = await hydrateDeliveryRequestRows(validRows);
    const positions = new Map(
        validRows.map(({ request }) => [request.id, request.cursorCreatedAt]),
    );
    return hydrated.flatMap((request) => {
        const createdAt = positions.get(request.id);
        return createdAt === undefined
            ? []
            : [{ request, position: { createdAt, id: request.id } }];
    });
}

type DeliveryRequestForHydration = SelectDeliveryRequest & {
    operation:
        | (typeof operations.$inferSelect & {
              raisedBed: SelectRaisedBed | null;
              raisedBedField: SelectRaisedBedField | null;
          })
        | null;
};

async function hydrateDeliveryRequestRows<
    TRequest extends DeliveryRequestForHydration,
>(
    filteredRows: Awaited<
        ReturnType<typeof reconstructDeliveryRequestRows<TRequest>>
    >,
) {
    if (filteredRows.length === 0) {
        return [];
    }

    const filteredOperationIds = filteredRows.map(
        (row) => row.request.operationId,
    );
    const uniqueRaisedBedIds = Array.from(
        new Set(
            filteredRows
                .map((row) => row.request.operation?.raisedBedId)
                .filter((id): id is number => id !== null && id !== undefined),
        ),
    );

    const [operationsWithState, operationEntities, fields, traceLinks] =
        await Promise.all([
            getOperationsByIds(filteredOperationIds),
            getEntitiesFormatted<OperationData>('operation').catch((error) => {
                console.error('Failed to fetch operation entities:', error);
                return null;
            }),
            uniqueRaisedBedIds.length > 0
                ? Promise.all(
                      uniqueRaisedBedIds.map(async (raisedBedId) => {
                          try {
                              return await getRaisedBedFieldsWithEvents(
                                  raisedBedId,
                              );
                          } catch (error) {
                              console.error(
                                  'Failed to fetch raised bed fields:',
                                  error,
                              );
                              return [];
                          }
                      }),
                  ).then((fieldGroups) => fieldGroups.flat())
                : Promise.resolve([]),
            getHarvestTraceLinksForOperationIds(filteredOperationIds).catch(
                (error) => {
                    console.error(
                        'Failed to fetch harvest trace links:',
                        error,
                    );
                    return [];
                },
            ),
        ]);

    const operationsById = new Map(
        operationsWithState.map((operation) => [operation.id, operation]),
    );
    const operationEntitiesById = new Map(
        (operationEntities ?? []).map((operationEntity) => [
            operationEntity.id,
            operationEntity,
        ]),
    );
    const fieldsById = new Map(fields.map((field) => [field.id, field]));
    const traceLinksByOperationId = new Map<
        number,
        (typeof traceLinks)[number]
    >();
    const traceLinkCountsByOperationId = new Map<number, number>();
    for (const link of traceLinks) {
        if (!traceLinksByOperationId.has(link.harvestOperationId)) {
            traceLinksByOperationId.set(link.harvestOperationId, link);
        }
        traceLinkCountsByOperationId.set(
            link.harvestOperationId,
            (traceLinkCountsByOperationId.get(link.harvestOperationId) ?? 0) +
                1,
        );
    }
    const traceLinksByOperationAndFieldId = new Map(
        traceLinks.map((link) => [
            `${link.harvestOperationId}:${link.raisedBedFieldId}`,
            link,
        ]),
    );
    const plantSortIds = Array.from(
        new Set(
            filteredRows
                .map((row) => {
                    const rawOperation = row.request.operation;
                    const raisedBedFieldId = rawOperation?.raisedBedFieldId;
                    const raisedBedField =
                        typeof raisedBedFieldId === 'number'
                            ? fieldsById.get(raisedBedFieldId)
                            : undefined;
                    const traceLink = getDeliveryTraceLink({
                        operationId: row.request.operationId,
                        raisedBedFieldId,
                        traceLinksByOperationId,
                        traceLinkCountsByOperationId,
                        traceLinksByOperationAndFieldId,
                    });

                    return getDeliveryPlantSortId({
                        traceLink,
                        raisedBedField,
                    });
                })
                .filter(
                    (plantSortId): plantSortId is number =>
                        plantSortId !== undefined,
                ),
        ),
    );
    const plantSorts = plantSortIds.length
        ? await getEntitiesFormatted<PlantSortData>('plantSort').catch(
              (error) => {
                  console.error('Failed to fetch plant sorts:', error);
                  return null;
              },
          )
        : null;
    const plantSortsById = new Map(
        (plantSorts ?? []).map((plantSort) => [plantSort.id, plantSort]),
    );

    return filteredRows.map(
        ({
            request,
            projection,
            accountId,
            slot,
            address,
            location,
            routeRevision,
        }) => {
            const rawOperation = request.operation;
            const operation =
                operationsById.get(request.operationId) ??
                rawOperation ??
                undefined;
            const raisedBedFieldId = rawOperation?.raisedBedFieldId;
            const raisedBedFieldWithEvents =
                typeof raisedBedFieldId === 'number'
                    ? fieldsById.get(raisedBedFieldId)
                    : undefined;
            const raisedBedField =
                typeof raisedBedFieldId === 'number'
                    ? (raisedBedFieldWithEvents ?? rawOperation?.raisedBedField)
                    : rawOperation?.raisedBedField;
            const traceLink = getDeliveryTraceLink({
                operationId: request.operationId,
                raisedBedFieldId,
                traceLinksByOperationId,
                traceLinkCountsByOperationId,
                traceLinksByOperationAndFieldId,
            });
            const plantSortId = getDeliveryPlantSortId({
                traceLink,
                raisedBedField: raisedBedFieldWithEvents,
            });
            const plantSort =
                typeof plantSortId === 'number'
                    ? (plantSortsById.get(plantSortId) ?? null)
                    : null;

            return {
                id: request.id,
                operationId: request.operationId,
                operation,
                operationData: rawOperation?.entityId
                    ? (operationEntitiesById.get(rawOperation.entityId) ?? null)
                    : null,
                raisedBed: rawOperation?.raisedBed ?? null,
                raisedBedField: raisedBedField ?? null,
                plantSort,
                state: projection.state,
                slot,
                address,
                location,
                mode: projection.mode,
                cancelReason: projection.cancelReason,
                deliveryException: projection.deliveryException,
                requestNotes: projection.requestNotes,
                deliveryNotes: projection.deliveryNotes,
                customerHandoffReceipt: projection.customerHandoffReceipt,
                surveySent: projection.surveySent,
                routeRevision,
                trace: traceLink
                    ? {
                          id: traceLink.id,
                          publicToken: traceLink.publicToken,
                          publicPath: traceLink.publicPath,
                      }
                    : null,
                createdAt: request.createdAt,
                updatedAt: request.updatedAt,
                accountId,
            };
        },
    );
}

// Get delivery requests for an account (legacy function signature)
export function getDeliveryRequests(
    accountId?: string,
    state?: string,
    slotId?: number,
    fromDate?: Date,
    toDate?: Date,
) {
    return getDeliveryRequestsWithEvents(
        accountId,
        state,
        slotId,
        fromDate,
        toDate,
    );
}

// Get a specific delivery request by ID with events
export async function getDeliveryRequest(
    requestId: string,
    db: DatabaseClient = storage(),
): Promise<DeliveryRequestWithEvents | undefined> {
    const request = await db.query.deliveryRequests.findFirst({
        where: and(eq(deliveryRequests.id, requestId)),
    });

    if (!request) return undefined;

    // Get events for this request
    const events = await getAllEvents(deliveryRequestEventTypes, [request.id], {
        db,
    });

    return reconstructDeliveryRequestFromEvents(request, events);
}

// Transaction-safe read for dispatch mutations: state, slot, address, location
// and ownership without the best-effort display enrichment.
export async function getDeliveryRequestCore(
    requestId: string,
    db: DatabaseClient = storage(),
): Promise<DeliveryRequestCore | undefined> {
    const request = await db.query.deliveryRequests.findFirst({
        where: eq(deliveryRequests.id, requestId),
    });

    if (!request) return undefined;

    const events = await getAllEvents(deliveryRequestEventTypes, [request.id], {
        db,
    });

    return reconstructDeliveryRequestCore(request, events, db);
}

export async function getDeliveryRequestOwners(
    requestIds: string[],
    db: DatabaseClient = storage(),
) {
    const uniqueRequestIds = Array.from(new Set(requestIds));
    if (uniqueRequestIds.length === 0) return [];
    const requests = await db.query.deliveryRequests.findMany({
        columns: { id: true },
        where: inArray(deliveryRequests.id, uniqueRequestIds),
        with: {
            operation: {
                columns: { accountId: true },
            },
        },
    });
    return requests.flatMap((request) =>
        request.operation?.accountId
            ? [
                  {
                      accountId: request.operation.accountId,
                      requestId: request.id,
                  },
              ]
            : [],
    );
}

// Get delivery requests by operation ID
export async function getDeliveryRequestByOperation(
    operationId: number,
): Promise<DeliveryRequestWithEvents | undefined> {
    const request = await storage().query.deliveryRequests.findFirst({
        where: and(eq(deliveryRequests.operationId, operationId)),
        with: {
            operation: {
                with: {
                    raisedBed: true,
                    raisedBedField: true,
                    entity: {
                        with: {
                            attributes: {
                                with: {
                                    attributeDefinition: true,
                                },
                            },
                        },
                    },
                },
            },
        },
    });

    if (!request) return undefined;

    // Get events and reconstruct state
    const events = await getAllEvents(deliveryRequestEventTypes, [request.id]);

    return reconstructDeliveryRequestFromEvents(request, events);
}

async function validateDeliveryRequestInput(
    data: DeliveryRequestInput,
    db: DatabaseClient = storage(),
    options: { closeExpiredSlot?: boolean } = {},
) {
    // Validate slot is available and not in the past
    const slot = await db.query.timeSlots.findFirst({
        where: eq(timeSlots.id, data.slotId),
    });

    if (!slot) {
        throw new Error('Time slot not found');
    }

    if (slot.status !== TimeSlotStatuses.SCHEDULED) {
        throw new Error('Time slot is not available for booking');
    }

    const now = new Date();

    if (slot.startAt < now) {
        throw new Error('Cannot book slots in the past');
    }

    if (hasTimeSlotCloseDeadlinePassed(slot, now)) {
        if (options.closeExpiredSlot ?? true) {
            await closeTimeSlot(slot.id);
        }
        throw new Error('Time slot is not available for booking');
    }

    if (slot.type !== data.mode) {
        throw new Error('Delivery mode does not match the selected time slot');
    }

    // Validate mode-specific requirements
    if (data.mode === 'delivery' && !data.addressId) {
        throw new Error('Address ID is required for delivery mode');
    }

    if (data.mode === 'pickup' && !data.locationId) {
        throw new Error('Location ID is required for pickup mode');
    }

    const operation = await db.query.operations.findFirst({
        columns: {
            id: true,
        },
        where: and(
            eq(operations.id, data.operationId),
            eq(operations.accountId, data.accountId),
            eq(operations.isDeleted, false),
        ),
    });

    if (!operation) {
        throw new Error('Operation not found or access denied');
    }

    if (data.mode === 'delivery' && data.addressId) {
        const address = await db.query.deliveryAddresses.findFirst({
            columns: { id: true },
            where: and(
                eq(deliveryAddresses.id, data.addressId),
                eq(deliveryAddresses.accountId, data.accountId),
                isNull(deliveryAddresses.deletedAt),
            ),
        });
        if (!address) {
            throw new Error('Delivery address not found or access denied');
        }
    }

    if (data.mode === 'pickup' && data.locationId) {
        const location = await db.query.pickupLocations.findFirst({
            where: eq(pickupLocations.id, data.locationId),
        });
        if (!location?.isActive || location.id !== slot.locationId) {
            throw new Error(
                'Pickup location does not match the selected time slot',
            );
        }
    }
}

async function insertDeliveryRequest(
    requestId: string,
    data: DeliveryRequestInput,
    db: DatabaseClient,
    options: {
        checkoutNotificationScope?: string;
        enqueueCheckoutNotifications?: boolean;
    } = {},
) {
    await db.insert(deliveryRequests).values({
        id: requestId,
        operationId: data.operationId,
    });
    await createEvent(
        knownEvents.delivery.requestCreatedV1(requestId, {
            operationId: data.operationId,
            slotId: data.slotId,
            mode: data.mode,
            addressId: data.addressId,
            locationId: data.locationId,
            notes: data.notes,
            accountId: data.accountId,
        }),
        db,
    );
    if (options.enqueueCheckoutNotifications) {
        await enqueueCheckoutDeliveryNotifications(
            {
                accountId: data.accountId,
                addressId: data.addressId,
                checkoutNotificationScope: options.checkoutNotificationScope,
                mode: data.mode,
                requestId,
                slotId: data.slotId,
            },
            db,
        );
    }
}

function assertExistingCheckoutDeliveryRequest(
    data: DeliveryRequestInput,
    event: DbEvent,
) {
    if (
        event.version !== 1 ||
        !event.data ||
        typeof event.data !== 'object' ||
        Array.isArray(event.data)
    ) {
        throw new CheckoutDeliveryRequestConflictError(
            'Existing checkout delivery request has malformed creation data.',
        );
    }
    const stored = event.data as Record<string, unknown>;
    const expected = {
        operationId: data.operationId,
        slotId: data.slotId,
        mode: data.mode,
        addressId: data.addressId ?? null,
        locationId: data.locationId ?? null,
        notes: data.notes ?? null,
        accountId: data.accountId,
    };
    const storedFingerprint = {
        operationId: stored.operationId,
        slotId: stored.slotId,
        mode: stored.mode,
        addressId: stored.addressId ?? null,
        locationId: stored.locationId ?? null,
        notes: stored.notes ?? null,
        accountId: stored.accountId,
    };
    const mismatch = (
        Object.keys(expected) as Array<keyof typeof expected>
    ).find((field) => storedFingerprint[field] !== expected[field]);
    if (mismatch) {
        throw new CheckoutDeliveryRequestConflictError(
            `Existing checkout delivery request conflicts on ${mismatch}.`,
        );
    }
}

async function getExistingCheckoutDeliveryRequest(
    data: DeliveryRequestInput,
    db: DatabaseClient,
): Promise<{ requestId: string; created: false } | null> {
    const existingRequests = await db.query.deliveryRequests.findMany({
        columns: { id: true },
        where: eq(deliveryRequests.operationId, data.operationId),
        limit: 2,
    });
    if (existingRequests.length > 1) {
        throw new CheckoutDeliveryRequestConflictError(
            'Operation has multiple delivery requests.',
        );
    }

    const existingRequest = existingRequests[0];
    if (!existingRequest) {
        return null;
    }

    const ownedOperation = await db.query.operations.findFirst({
        columns: { id: true },
        where: and(
            eq(operations.id, data.operationId),
            eq(operations.accountId, data.accountId),
            eq(operations.isDeleted, false),
        ),
    });
    if (!ownedOperation) {
        throw new Error('Operation not found or access denied');
    }

    const creationEvents = await getAllEvents(
        knownEventTypes.delivery.requestCreated,
        [existingRequest.id],
        { db },
    );
    if (creationEvents.length !== 1) {
        throw new CheckoutDeliveryRequestConflictError(
            'Existing checkout delivery request has invalid creation history.',
        );
    }
    assertExistingCheckoutDeliveryRequest(data, creationEvents[0]);
    return { requestId: existingRequest.id, created: false };
}

// Create a new delivery request with event sourcing.
// Ordinary callers retain the historical duplicate-rejection contract.
export async function createDeliveryRequest(
    data: DeliveryRequestInput,
): Promise<string> {
    const requestId = randomUUID();
    await validateDeliveryRequestInput(data);

    return await withDeliveryDispatchTransaction(async (tx) => {
        const existingRequest = await tx.query.deliveryRequests.findFirst({
            columns: { id: true },
            where: eq(deliveryRequests.operationId, data.operationId),
        });
        if (existingRequest) {
            throw new Error('Operation already has a delivery request');
        }

        await insertDeliveryRequest(requestId, data, tx);

        return requestId;
    });
}

export async function getOrCreateDeliveryRequest(
    data: DeliveryRequestInput,
    options: { checkoutNotificationScope?: string } = {},
): Promise<{ requestId: string; created: boolean }> {
    const existing = await getExistingCheckoutDeliveryRequest(data, storage());
    if (existing) {
        return existing;
    }

    // Validate before acquiring the dispatch lock because closing an expired
    // slot acquires that same lock on its own transaction.
    await validateDeliveryRequestInput(data);

    return await withDeliveryDispatchTransaction(async (tx) => {
        const existingAfterLock = await getExistingCheckoutDeliveryRequest(
            data,
            tx,
        );
        if (existingAfterLock) {
            return existingAfterLock;
        }

        await validateDeliveryRequestInput(data, tx, {
            closeExpiredSlot: false,
        });
        const requestId = randomUUID();
        await insertDeliveryRequest(requestId, data, tx, {
            checkoutNotificationScope: options.checkoutNotificationScope,
            enqueueCheckoutNotifications: true,
        });
        return { requestId, created: true };
    });
}

// Change the time slot for an existing delivery request. Returns false when the
// request already has the slot, so the caller announces only a real change.
export async function changeDeliveryRequestSlot(
    requestId: string,
    newSlotId: number,
): Promise<boolean> {
    // Validate new slot
    const slot = await storage().query.timeSlots.findFirst({
        where: eq(timeSlots.id, newSlotId),
    });

    if (!slot) {
        throw new Error('Time slot not found');
    }

    if (slot.status === TimeSlotStatuses.ARCHIVED) {
        throw new Error('Time slot is archived and cannot be used');
    }

    if (slot.status !== TimeSlotStatuses.SCHEDULED) {
        throw new Error('Time slot is not available for booking');
    }

    const now = new Date();

    if (hasTimeSlotCloseDeadlinePassed(slot, now)) {
        await closeTimeSlot(slot.id);
        throw new Error('Time slot is not available for booking');
    }

    return await withDeliveryDispatchTransaction(async (tx) => {
        const request = await getDeliveryRequestCore(requestId, tx);

        if (!request) {
            throw new Error('Delivery request not found');
        }
        if (
            request.state === DeliveryRequestStates.CANCELLED ||
            request.state === DeliveryRequestStates.FULFILLED
        ) {
            throw new DeliveryRequestSlotChangeError(request.state);
        }
        if (!request.slot?.id) {
            throw new Error('Delivery request has no slot to change');
        }
        if (request.slot.id === newSlotId) return false;
        await assertDeliveryRequestHasNoActiveAssignment(requestId, tx);

        await createEvent(
            knownEvents.delivery.requestSlotChangedV1(requestId, {
                previousSlotId: request.slot.id,
                newSlotId,
            }),
            tx,
        );
        return true;
    });
}

// Returns false when the request was already cancelled, so the caller announces
// only its own cancellation.
export async function cancelDeliveryRequest(
    requestId: string,
    actorType: 'user' | 'admin' | 'system',
    cancelReason: string,
    note?: string,
    actorId?: string,
): Promise<boolean> {
    return await withDeliveryDispatchTransaction(async (tx) => {
        const cancelledAt = new Date();
        const request = await getDeliveryRequestCore(requestId, tx);

        if (!request) {
            throw new Error('Delivery request not found');
        }
        const recordedByUser = actorId
            ? await tx.query.users.findFirst({
                  columns: { id: true },
                  where: eq(users.id, actorId),
              })
            : undefined;
        if (request.state === DeliveryRequestStates.CANCELLED) {
            await cancelActiveDeliveryRunAssignment({
                requestId,
                occurredAt: cancelledAt,
                recordedByUserId: recordedByUser?.id,
                db: tx,
            });
            return false;
        }
        if (request.state === DeliveryRequestStates.FULFILLED) {
            throw new Error('Cannot cancel a fulfilled delivery request');
        }
        if (actorType === 'user' && request.slot?.id) {
            const cutoffHours = 12;
            const cutoffTime = new Date(
                request.slot.startAt.getTime() - cutoffHours * 60 * 60 * 1000,
            );
            if (new Date() >= cutoffTime) {
                throw new Error('Cannot cancel - cutoff time has passed');
            }
        }

        await createEvent(
            knownEvents.delivery.requestCancelledV1(requestId, {
                actorType,
                cancelReason,
                note,
                cancelledBy: actorId,
            }),
            tx,
        );
        await cancelActiveDeliveryRunAssignment({
            requestId,
            occurredAt: cancelledAt,
            recordedByUserId: recordedByUser?.id,
            db: tx,
        });
        return true;
    });
}

export async function cancelDeliveryRequestForAccount({
    requestId,
    accountId,
    cancelReason,
    note,
    actorUserId,
}: {
    requestId: string;
    accountId: string;
    cancelReason: string;
    note?: string;
    actorUserId?: string;
}): Promise<void> {
    const request = await getDeliveryRequest(requestId);

    if (!request || request.accountId !== accountId) {
        throw new Error('Delivery request not found');
    }

    await cancelDeliveryRequest(
        requestId,
        'user',
        cancelReason,
        note,
        actorUserId,
    );
}

// Returns false when the request was not cancelled, so the caller announces only
// a real restore.
export async function uncancelDeliveryRequest(
    requestId: string,
): Promise<boolean> {
    return await withDeliveryDispatchTransaction(async (tx) => {
        const request = await getDeliveryRequestCore(requestId, tx);
        if (!request) throw new Error('Delivery request not found');
        if (request.state !== DeliveryRequestStates.CANCELLED) return false;

        await createEvent(
            knownEvents.delivery.requestConfirmedV1(requestId, {
                status: DeliveryRequestStates.CONFIRMED,
            }),
            tx,
        );
        return true;
    });
}

const progressEvents = {
    confirmed: (id: string) =>
        knownEvents.delivery.requestConfirmedV1(id, {
            status: DeliveryRequestStates.CONFIRMED,
        }),
    preparing: (id: string) =>
        knownEvents.delivery.requestPreparingV1(id, {
            status: DeliveryRequestStates.PREPARING,
        }),
    ready: (id: string) =>
        knownEvents.delivery.requestReadyV1(id, {
            status: DeliveryRequestStates.READY,
        }),
};

// Returns false when the request already has this status or is cancelled. Only
// uncancelDeliveryRequest brings back a request its customer thinks is off.
async function setDeliveryRequestProgress(
    requestId: string,
    status: keyof typeof progressEvents,
) {
    return await withDeliveryDispatchTransaction(async (tx) => {
        const request = await getDeliveryRequestCore(requestId, tx);
        if (!request) throw new Error('Delivery request not found');
        if (
            request.state === status ||
            request.state === DeliveryRequestStates.CANCELLED
        ) {
            return false;
        }
        await createEvent(progressEvents[status](requestId), tx);
        return true;
    });
}

export async function confirmDeliveryRequest(requestId: string) {
    return await setDeliveryRequestProgress(
        requestId,
        DeliveryRequestStates.CONFIRMED,
    );
}

export async function prepareDeliveryRequest(requestId: string) {
    return await setDeliveryRequestProgress(
        requestId,
        DeliveryRequestStates.PREPARING,
    );
}

export async function readyDeliveryRequest(requestId: string) {
    return await setDeliveryRequestProgress(
        requestId,
        DeliveryRequestStates.READY,
    );
}

// Compare the reviewed snapshot under the same lock as the write. A retry or a
// second admin submitting an old preview cannot advance a request twice.
export async function advanceDeliveryRequestFromState({
    id,
    state,
    slotId,
}: {
    id: string;
    state: string;
    slotId: number | null;
}) {
    return withDeliveryDispatchTransaction(async (tx) => {
        const request = await getDeliveryRequestCore(id, tx);
        if (
            !request ||
            request.state !== state ||
            (request.slot?.id ?? null) !== slotId
        ) {
            return false;
        }
        switch (state) {
            case DeliveryRequestStates.PENDING:
                await createEvent(progressEvents.confirmed(id), tx);
                break;
            case DeliveryRequestStates.CONFIRMED:
                await createEvent(progressEvents.preparing(id), tx);
                break;
            case DeliveryRequestStates.PREPARING:
                await createEvent(progressEvents.ready(id), tx);
                break;
            case DeliveryRequestStates.READY:
                await fulfillDeliveryRequest(id, undefined, tx);
                break;
            default:
                return false;
        }
        return true;
    });
}

export async function getPendingDeliveryReadyEmailRequestIds({
    readyBefore,
    limit = 200,
}: {
    readyBefore: Date;
    limit?: number;
}): Promise<PendingDeliveryReadyEmailRequest[]> {
    const processedEvents = alias(
        events,
        'delivery_ready_email_processed_events',
    );
    const pendingReadyEvents = await storage()
        .select({
            requestId: events.aggregateId,
            readyEventId: events.id,
        })
        .from(events)
        .where(
            and(
                eq(events.type, knownEventTypes.delivery.requestReady),
                lte(events.createdAt, readyBefore),
                notExists(
                    storage()
                        .select({ id: processedEvents.id })
                        .from(processedEvents)
                        .where(
                            and(
                                eq(
                                    processedEvents.type,
                                    knownEventTypes.delivery
                                        .requestReadyEmailProcessed,
                                ),
                                eq(
                                    processedEvents.aggregateId,
                                    events.aggregateId,
                                ),
                                eq(
                                    sql<string>`${processedEvents.data}->>'readyEventId'`,
                                    sql<string>`${events.id}::text`,
                                ),
                                or(
                                    eq(
                                        sql<string>`${processedEvents.data}->>'completed'`,
                                        'true',
                                    ),
                                    eq(
                                        sql<string>`${processedEvents.data}->>'skipped'`,
                                        'true',
                                    ),
                                ),
                            ),
                        ),
                ),
            ),
        )
        .orderBy(asc(events.createdAt), asc(events.id))
        .limit(limit);

    if (pendingReadyEvents.length === 0) {
        return [];
    }

    const requestIds = Array.from(
        new Set(pendingReadyEvents.map((event) => event.requestId)),
    );
    const readyEventIds = new Set(
        pendingReadyEvents.map((event) => event.readyEventId),
    );
    const processedReadyEvents = await storage()
        .select({
            data: events.data,
        })
        .from(events)
        .where(
            and(
                eq(
                    events.type,
                    knownEventTypes.delivery.requestReadyEmailProcessed,
                ),
                inArray(events.aggregateId, requestIds),
            ),
        );
    const processedRecipients = new Map<number, Set<string>>();

    for (const event of processedReadyEvents) {
        if (!event.data || typeof event.data !== 'object') {
            continue;
        }

        const data = event.data as {
            readyEventId?: unknown;
            sentTo?: unknown;
        };
        if (
            typeof data.readyEventId !== 'number' ||
            !readyEventIds.has(data.readyEventId) ||
            !Array.isArray(data.sentTo)
        ) {
            continue;
        }

        const recipients =
            processedRecipients.get(data.readyEventId) ?? new Set<string>();
        for (const recipient of data.sentTo) {
            if (typeof recipient === 'string') {
                recipients.add(recipient);
            }
        }
        processedRecipients.set(data.readyEventId, recipients);
    }

    return pendingReadyEvents.map((event) => ({
        requestId: event.requestId,
        readyEventId: event.readyEventId,
        processedRecipients: Array.from(
            processedRecipients.get(event.readyEventId) ?? [],
        ),
    }));
}

export async function markDeliveryReadyEmailsProcessed({
    readyEvents,
    recipients,
    batchRequestIds = readyEvents.map((event) => event.requestId),
    completed,
    skipped,
}: {
    readyEvents: {
        requestId: string;
        readyEventId: number;
    }[];
    recipients: string[];
    batchRequestIds?: string[];
    completed?: boolean;
    skipped?: boolean;
}): Promise<void> {
    if (readyEvents.length === 0) {
        return;
    }

    await Promise.all(
        readyEvents.map(({ requestId, readyEventId }) =>
            createEvent(
                knownEvents.delivery.requestReadyEmailProcessedV1(requestId, {
                    readyEventId,
                    sentTo: recipients,
                    batchRequestIds,
                    completed,
                    skipped,
                }),
            ),
        ),
    );
}

// Fulfill a delivery request. Returns false when it was already fulfilled.
export async function fulfillDeliveryRequest(
    requestId: string,
    deliveryNotes?: string,
    db?: DatabaseClient,
    handoffVerification?: DeliveryRequestHandoffVerificationPayload,
    fulfilledAt?: Date,
): Promise<boolean> {
    if (!db) {
        return await withDeliveryDispatchTransaction(
            async (tx) =>
                await fulfillDeliveryRequest(
                    requestId,
                    deliveryNotes,
                    tx,
                    handoffVerification,
                    fulfilledAt,
                ),
        );
    }

    await acquireDeliveryDispatchLock(db);
    const request = await getDeliveryRequestCore(requestId, db);

    if (!request) {
        throw new DeliveryRequestFulfillmentError(
            DeliveryRequestFulfillmentErrorCodes.NOT_FOUND,
            'Delivery request not found',
        );
    }

    if (request.state === DeliveryRequestStates.FULFILLED) {
        // Idempotent - already fulfilled
        return false;
    }

    if (request.state === DeliveryRequestStates.CANCELLED) {
        throw new DeliveryRequestFulfillmentError(
            DeliveryRequestFulfillmentErrorCodes.STATE_CONFLICT,
            'Cannot fulfill a cancelled delivery request',
        );
    }
    if (
        request.state === DeliveryRequestStates.DEFERRED ||
        request.state === DeliveryRequestStates.FAILED
    ) {
        throw new DeliveryRequestFulfillmentError(
            DeliveryRequestFulfillmentErrorCodes.STATE_CONFLICT,
            'Cannot fulfill a delivery request with an exception outcome',
        );
    }

    // Create the fulfillment event
    await createEvent(
        handoffVerification
            ? knownEvents.delivery.requestFulfilledV2(requestId, {
                  status: DeliveryRequestStates.FULFILLED,
                  deliveryNotes,
                  fulfilledAt: (fulfilledAt ?? new Date()).toISOString(),
                  handoffVerification,
              })
            : knownEvents.delivery.requestFulfilledV1(requestId, {
                  status: DeliveryRequestStates.FULFILLED,
                  deliveryNotes,
              }),
        db,
    );
    return true;
}

export interface DeliverySurveyCandidate {
    requestId: string;
    accountId: string;
    accountTimeZone: string;
    operationId: number;
    fulfilledAt: Date;
    userEmails: { userId: string; email: string }[];
    monthKey: string;
    monthAlreadySent: boolean;
}

export async function getDeliverySurveyCandidates({
    since,
}: {
    since: Date;
}): Promise<DeliverySurveyCandidate[]> {
    const fulfilledEvents = await storage().query.events.findMany({
        where: and(
            eq(events.type, knownEventTypes.delivery.requestFulfilled),
            gte(events.createdAt, since),
        ),
        orderBy: [asc(events.createdAt)],
    });

    if (fulfilledEvents.length === 0) {
        return [];
    }

    const requestIds = fulfilledEvents.map((event) => event.aggregateId);

    const fulfilledEventMap = new Map(
        fulfilledEvents.map((event) => [event.aggregateId, event] as const),
    );

    const surveySentEvents = await storage().query.events.findMany({
        where: and(
            eq(events.type, knownEventTypes.delivery.requestSurveySent),
            inArray(events.aggregateId, requestIds),
        ),
    });

    const surveySentIds = new Set(
        surveySentEvents.map((event) => event.aggregateId),
    );

    const pendingEvents = fulfilledEvents.filter(
        (event) => !surveySentIds.has(event.aggregateId),
    );

    if (pendingEvents.length === 0) {
        return [];
    }

    const requests = await storage().query.deliveryRequests.findMany({
        where: inArray(deliveryRequests.id, requestIds),
        with: {
            operation: true,
        },
    });

    const requestsById = new Map(
        requests.map((request) => [request.id, request] as const),
    );

    const getMonthKey = (date: Date) => {
        const monthDate = new Date(date);
        const year = monthDate.getFullYear();
        const month = String(monthDate.getMonth() + 1).padStart(2, '0');
        return `${year}-${month}`;
    };

    const sentMonthKeys = new Set<string>();

    for (const event of surveySentEvents) {
        const request = requestsById.get(event.aggregateId);
        const fulfilledEvent = fulfilledEventMap.get(event.aggregateId);

        const accountId = request?.operation?.accountId;
        if (!accountId || !fulfilledEvent) {
            continue;
        }

        const monthKey = getMonthKey(fulfilledEvent.createdAt);
        sentMonthKeys.add(`${accountId}:${monthKey}`);
    }

    const accountIds = Array.from(
        new Set(
            requests
                .map((request) => request.operation?.accountId)
                .filter((id): id is string => Boolean(id)),
        ),
    );

    const accountUserRows = accountIds.length
        ? await storage()
              .select({
                  accountId: accountUsers.accountId,
                  userId: accountUsers.userId,
                  email: users.userName,
              })
              .from(accountUsers)
              .innerJoin(users, eq(accountUsers.userId, users.id))
              .where(inArray(accountUsers.accountId, accountIds))
        : [];

    // Fetch account timezones
    const accountTimeZones = accountIds.length
        ? await storage()
              .select({
                  id: accounts.id,
                  timeZone: accounts.timeZone,
              })
              .from(accounts)
              .where(inArray(accounts.id, accountIds))
        : [];

    const accountTimeZoneMap = new Map(
        accountTimeZones.map((a) => [a.id, a.timeZone] as const),
    );

    return pendingEvents
        .map((event) => {
            const request = requestsById.get(event.aggregateId);

            const accountId = request?.operation?.accountId;
            const operationId = request?.operationId;

            if (!accountId || !operationId) {
                return null;
            }

            const monthKey = getMonthKey(event.createdAt);
            const monthAlreadySent = sentMonthKeys.has(
                `${accountId}:${monthKey}`,
            );

            const userEmails = accountUserRows
                .filter((row) => row.accountId === accountId)
                .map((row) => ({
                    userId: row.userId,
                    email: row.email ?? '',
                }))
                .filter((row) => row.email.length > 0);

            const accountTimeZone =
                accountTimeZoneMap.get(accountId) ?? 'Europe/Paris';

            return {
                requestId: event.aggregateId,
                accountId,
                accountTimeZone,
                operationId,
                fulfilledAt: event.createdAt,
                userEmails,
                monthKey,
                monthAlreadySent,
            } satisfies DeliverySurveyCandidate;
        })
        .filter(
            (candidate): candidate is DeliverySurveyCandidate =>
                candidate !== null,
        );
}

export async function markDeliverySurveySent(
    requestId: string,
    sentTo: string[],
) {
    await createEvent(
        knownEvents.delivery.requestSurveySentV1(requestId, {
            sentTo,
        }),
    );
}
