import 'server-only';
import { and, desc, eq, sql } from 'drizzle-orm';
import { publicReadCached } from '../cache/publicReadCache';
import {
    type InsertPickupLocation,
    pickupLocations,
    type SelectPickupLocation,
    type UpdatePickupLocation,
} from '../schema';
import { storage } from '../storage';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

// Get all active pickup locations
export function getPickupLocations(): Promise<SelectPickupLocation[]> {
    return storage().query.pickupLocations.findMany({
        where: eq(pickupLocations.isActive, true),
        orderBy: [desc(pickupLocations.createdAt)],
    });
}

export function listPickupLocationsPage(page: {
    limit: number;
    after?: { id: number; createdAt: string };
}) {
    return publicReadCached(
        `pickup-locations:${page.limit}:${page.after?.createdAt ?? ''}:${page.after?.id ?? ''}`,
        async () =>
            storage().query.pickupLocations.findMany({
                extras: {
                    cursorCreatedAt:
                        sql<string>`to_char(${pickupLocations.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                            'cursor_created_at',
                        ),
                },
                where: and(
                    eq(pickupLocations.isActive, true),
                    page.after
                        ? sql`(${pickupLocations.createdAt}, ${pickupLocations.id}) < (${page.after.createdAt}::timestamp, ${page.after.id})`
                        : undefined,
                ),
                orderBy: [
                    desc(pickupLocations.createdAt),
                    desc(pickupLocations.id),
                ],
                limit: page.limit,
            }),
        ['pickup_locations'],
    );
}

// Get all pickup locations (including inactive, for admin)
export function getAllPickupLocations(): Promise<SelectPickupLocation[]> {
    return storage().query.pickupLocations.findMany({
        orderBy: [
            desc(pickupLocations.isActive),
            desc(pickupLocations.createdAt),
        ],
    });
}

// Get a specific pickup location by ID
export function getPickupLocation(
    locationId: number,
    db: DatabaseClient = storage(),
): Promise<SelectPickupLocation | undefined> {
    return db.query.pickupLocations.findFirst({
        where: eq(pickupLocations.id, locationId),
    });
}

// Create a new pickup location
export async function createPickupLocation(
    data: InsertPickupLocation,
): Promise<number> {
    const result = await storage()
        .insert(pickupLocations)
        .values(data)
        .returning({ id: pickupLocations.id });

    if (!result[0]?.id) {
        throw new Error('Failed to create pickup location');
    }

    return result[0].id;
}

// Update a pickup location
export async function updatePickupLocation(
    update: UpdatePickupLocation,
): Promise<void> {
    const result = await storage()
        .update(pickupLocations)
        .set(update)
        .where(eq(pickupLocations.id, update.id))
        .returning({ id: pickupLocations.id });

    if (!result[0]?.id) {
        throw new Error(
            'Failed to update pickup location - location not found',
        );
    }
}

// Deactivate a pickup location (soft delete)
export async function deactivatePickupLocation(
    locationId: number,
): Promise<void> {
    const result = await storage()
        .update(pickupLocations)
        .set({ isActive: false })
        .where(eq(pickupLocations.id, locationId))
        .returning({ id: pickupLocations.id });

    if (!result[0]?.id) {
        throw new Error(
            'Failed to deactivate pickup location - location not found',
        );
    }
}

// Activate a pickup location
export async function activatePickupLocation(
    locationId: number,
): Promise<void> {
    const result = await storage()
        .update(pickupLocations)
        .set({ isActive: true })
        .where(eq(pickupLocations.id, locationId))
        .returning({ id: pickupLocations.id });

    if (!result[0]?.id) {
        throw new Error(
            'Failed to activate pickup location - location not found',
        );
    }
}
