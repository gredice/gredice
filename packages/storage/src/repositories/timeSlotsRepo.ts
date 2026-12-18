import 'server-only';
import { deliveryCalendarRange } from '@gredice/js/delivery';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { WarmPublicContent } from '../cache/publicContentWarmup';
import { publicReadCached } from '../cache/publicReadCache';
import { bustDeliveryRequestsCache } from '../cache/scheduleCache';
import { assertTimeSlotClosesBeforeStart } from '../helpers/timeSlotAutomation';
import {
    type InsertTimeSlot,
    type SelectTimeSlot,
    type TimeSlotStatus,
    TimeSlotStatuses,
    timeSlots,
    type UpdateTimeSlot,
} from '../schema';
import { storage } from '../storage';
import { withDeliveryDispatchTransaction } from './deliveryDispatchRepo';
import { assertDeliveryTimeSlotHasNoActiveAssignment } from './deliveryRunAssignmentsRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

export async function getTimeSlot(
    slotId: number,
    db: DatabaseClient = storage(),
): Promise<SelectTimeSlot | undefined> {
    return db.query.timeSlots.findFirst({
        where: eq(timeSlots.id, slotId),
        with: {
            location: true,
        },
    });
}

// Get all slots for admin view
export async function getAllTimeSlots(
    type?: 'delivery' | 'pickup',
    locationId?: number,
    status?: string,
): Promise<SelectTimeSlot[]> {
    const conditions = [];

    if (type) {
        conditions.push(eq(timeSlots.type, type));
    }

    if (locationId) {
        conditions.push(eq(timeSlots.locationId, locationId));
    }

    if (status) {
        conditions.push(eq(timeSlots.status, status));
    }

    return storage().query.timeSlots.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        orderBy: [desc(timeSlots.startAt)],
        with: {
            location: true,
        },
    });
}

// Create a new time slot
export async function createTimeSlot(data: InsertTimeSlot): Promise<number> {
    // Validate that endAt = startAt + 2h
    const startAt = new Date(data.startAt);
    const expectedEndAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000); // +2 hours
    assertTimeSlotClosesBeforeStart({
        startAt,
        closesAt: data.closesAt ?? null,
    });

    if (data.endAt.getTime() !== expectedEndAt.getTime()) {
        throw new Error('End time must be exactly 2 hours after start time');
    }

    // Validate that start time aligns to hour boundary
    if (startAt.getMinutes() !== 0 || startAt.getSeconds() !== 0) {
        throw new Error('Start time must align to hour boundary (00:00)');
    }

    // Check for overlapping slots
    const existingSlot = await storage().query.timeSlots.findFirst({
        where: and(
            eq(timeSlots.locationId, data.locationId),
            eq(timeSlots.type, data.type),
            eq(timeSlots.startAt, data.startAt),
        ),
    });

    if (existingSlot) {
        throw new Error(
            'Slot already exists for this location, type, and time',
        );
    }

    const result = await storage()
        .insert(timeSlots)
        .values(data)
        .returning({ id: timeSlots.id });

    if (!result[0]?.id) {
        throw new Error('Failed to create time slot');
    }

    return result[0].id;
}

// Update a time slot
export async function updateTimeSlot(update: UpdateTimeSlot): Promise<void> {
    await withDeliveryDispatchTransaction(async (tx) => {
        if (
            update.locationId !== undefined ||
            update.type !== undefined ||
            update.startAt !== undefined ||
            update.endAt !== undefined
        ) {
            await assertDeliveryTimeSlotHasNoActiveAssignment(update.id, tx);
        }

        if (update.startAt !== undefined || update.closesAt !== undefined) {
            const existingSlot = await tx.query.timeSlots.findFirst({
                where: eq(timeSlots.id, update.id),
            });

            if (!existingSlot) {
                throw new Error('Failed to update time slot - slot not found');
            }

            assertTimeSlotClosesBeforeStart({
                startAt: update.startAt ?? existingSlot.startAt,
                closesAt:
                    update.closesAt === undefined
                        ? existingSlot.closesAt
                        : update.closesAt,
            });
        }

        const result = await tx
            .update(timeSlots)
            .set(update)
            .where(eq(timeSlots.id, update.id))
            .returning({ id: timeSlots.id });

        if (!result[0]?.id) {
            throw new Error('Failed to update time slot - slot not found');
        }
    });
    await bustDeliveryRequestsCache();
}

// Close a time slot (prevents new bookings)
export async function closeTimeSlot(slotId: number): Promise<void> {
    await updateTimeSlot({ id: slotId, status: TimeSlotStatuses.CLOSED });
}

// Archive old time slots
export async function archiveTimeSlot(slotId: number): Promise<void> {
    await updateTimeSlot({ id: slotId, status: TimeSlotStatuses.ARCHIVED });
}

// Bulk generate time slots
export interface BulkSlotCreationParams {
    startDate: Date;
    daysAhead: number;
    windows: string[]; // Array of time strings like ['08:00', '10:00', '12:00']
    type: 'delivery' | 'pickup';
    locationId: number;
}

export async function bulkGenerateTimeSlots(
    params: BulkSlotCreationParams,
): Promise<{ created: number; skippedExisting: number }> {
    const { startDate, daysAhead, windows, type, locationId } = params;

    let created = 0;
    let skippedExisting = 0;

    for (let dayOffset = 0; dayOffset < daysAhead; dayOffset++) {
        const currentDate = new Date(startDate);
        currentDate.setDate(currentDate.getDate() + dayOffset);

        for (const window of windows) {
            const [hours, minutes] = window.split(':').map(Number);

            const startAt = new Date(currentDate);
            startAt.setHours(hours, minutes || 0, 0, 0);

            const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000); // +2 hours

            try {
                await createTimeSlot({
                    locationId,
                    type,
                    startAt,
                    endAt,
                    status: TimeSlotStatuses.SCHEDULED,
                });
                created++;
            } catch (error) {
                // If slot already exists, skip it
                if (
                    error instanceof Error &&
                    error.message.includes('already exists')
                ) {
                    skippedExisting++;
                } else {
                    throw error; // Re-throw other errors
                }
            }
        }
    }

    return { created, skippedExisting };
}

// Unified function for API - get time slots with filters
export interface GetTimeSlotsParams {
    type?: 'delivery' | 'pickup';
    locationId?: number;
    fromDate?: Date;
    toDate?: Date;
    status?: TimeSlotStatus | TimeSlotStatus[];
}

export async function getTimeSlots(params: GetTimeSlotsParams = {}) {
    return storage().query.timeSlots.findMany({
        where: and(...timeSlotConditions(params)),
        orderBy: [asc(timeSlots.startAt), asc(timeSlots.id)],
        with: { location: true },
    });
}

async function readTimeSlotsPage(
    params: GetTimeSlotsParams,
    page: {
        limit?: number;
        after?: { id: number; startAt: string };
    },
) {
    return storage().query.timeSlots.findMany({
        // Pin the public v1 payload even if either table gains new columns.
        columns: {
            id: true,
            locationId: true,
            type: true,
            startAt: true,
            endAt: true,
            closesAt: true,
            status: true,
            createdAt: true,
            updatedAt: true,
        },
        extras: {
            cursorStartAt:
                sql<string>`to_char(${timeSlots.startAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_start_at',
                ),
        },
        where: and(
            ...timeSlotConditions(params),
            page.after
                ? sql`(${timeSlots.startAt}, ${timeSlots.id}) > (${page.after.startAt}::timestamp, ${page.after.id})`
                : undefined,
        ),
        orderBy: [asc(timeSlots.startAt), asc(timeSlots.id)],
        with: {
            location: {
                columns: {
                    id: true,
                    name: true,
                    street1: true,
                    street2: true,
                    city: true,
                    postalCode: true,
                    countryCode: true,
                    isActive: true,
                    createdAt: true,
                    updatedAt: true,
                },
            },
        },
        limit: page.limit,
    });
}

const dayMs = 86_400_000;
const timeSlotTables = ['time_slots', 'pickup_locations'];

// Calendar pages use rolling millisecond bounds. A bounded UTC-day envelope
// lets consecutive requests share the same rows while retaining exact cutoffs.
function timeSlotEnvelope({
    fromDate,
    toDate,
    type,
    locationId,
    status = TimeSlotStatuses.SCHEDULED,
}: GetTimeSlotsParams & { fromDate: Date; toDate: Date }) {
    const startDay = Math.floor(fromDate.getTime() / dayMs);
    const endDay = Math.floor(toDate.getTime() / dayMs) + 1;
    const statuses = Array.isArray(status) ? [...status] : [status];
    const envelope = {
        type,
        locationId,
        status: statuses,
        fromDate: new Date(startDay * dayMs),
        toDate: new Date(endDay * dayMs),
    };
    const key = JSON.stringify([
        startDay,
        endDay - startDay,
        type,
        locationId,
        statuses,
    ]);
    return {
        key: `delivery-slots:v1:${key}`,
        read: () => readTimeSlotsPage(envelope, {}),
    };
}

export async function warmDeliveryCalendar(warm: WarmPublicContent) {
    const { key, read } = timeSlotEnvelope({
        ...deliveryCalendarRange(),
        status: [
            TimeSlotStatuses.SCHEDULED,
            TimeSlotStatuses.CLOSED,
            TimeSlotStatuses.ARCHIVED,
        ],
    });
    try {
        await warm(key, read, timeSlotTables);
    } catch {
        console.warn('Failed to warm the public delivery calendar');
    }
}

export async function listTimeSlotsPage(
    params: GetTimeSlotsParams,
    page: { limit: number; after?: { id: number; startAt: string } },
) {
    const { fromDate, toDate, locationId } = params;
    if (
        !fromDate ||
        !toDate ||
        toDate < fromDate ||
        toDate.getTime() - fromDate.getTime() > 32 * dayMs ||
        (locationId !== undefined &&
            (!Number.isSafeInteger(locationId) || locationId <= 0))
    ) {
        return publicReadCached(
            `delivery-slots-page:${JSON.stringify([params, page])}`,
            () => readTimeSlotsPage(params, page),
            timeSlotTables,
        );
    }
    const { key, read } = timeSlotEnvelope({ ...params, fromDate, toDate });
    const rows = await publicReadCached(key, read, timeSlotTables);
    const micros = (date: Date) => date.toISOString().replace('Z', '000Z');
    const from = micros(fromDate);
    const to = micros(toDate);
    const boundary = page.after;
    // Keep Postgres microseconds when comparing a cursor to rows sharing a millisecond.
    const cursorTime = boundary?.startAt.replace(
        /(?:\.(\d+))?Z$/,
        (_, fraction = '') => `.${fraction.padEnd(6, '0')}Z`,
    );
    return rows
        .filter(
            (row) =>
                row.cursorStartAt >= from &&
                row.cursorStartAt <= to &&
                (!boundary ||
                    !cursorTime ||
                    row.cursorStartAt > cursorTime ||
                    (row.cursorStartAt === cursorTime && row.id > boundary.id)),
        )
        .slice(0, page.limit);
}

function timeSlotConditions(params: GetTimeSlotsParams) {
    const {
        type,
        locationId,
        fromDate,
        toDate,
        status = TimeSlotStatuses.SCHEDULED,
    } = params;

    const statuses = Array.isArray(status) ? status : [status];
    const conditions = [inArray(timeSlots.status, statuses)];

    if (type) {
        conditions.push(eq(timeSlots.type, type));
    }

    if (locationId) {
        conditions.push(eq(timeSlots.locationId, locationId));
    }

    if (fromDate) {
        conditions.push(gte(timeSlots.startAt, fromDate));
    }

    if (toDate) {
        conditions.push(lte(timeSlots.startAt, toDate));
    }

    return conditions;
}

// Archive past slots (helper for cleanup)
export async function archivePastSlots(): Promise<number> {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(23, 59, 59, 999);

    const past = and(
        lte(timeSlots.endAt, yesterday),
        eq(timeSlots.status, TimeSlotStatuses.SCHEDULED),
    );
    const db = storage();
    const [candidate] = await db
        .select({ id: timeSlots.id })
        .from(timeSlots)
        .where(past)
        .limit(1);
    if (!candidate) return 0;

    const result = await db
        .update(timeSlots)
        .set({ status: TimeSlotStatuses.ARCHIVED })
        .where(past)
        .returning({ id: timeSlots.id });

    if (result.length) await bustDeliveryRequestsCache();
    return result.length;
}
