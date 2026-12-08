import 'server-only';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import {
    deliveryAddresses,
    type InsertDeliveryAddress,
    type SelectDeliveryAddress,
    type UpdateDeliveryAddress,
} from '../schema';
import { storage } from '../storage';
import { withDeliveryDispatchTransaction } from './deliveryDispatchRepo';
import { assertDeliveryAddressHasNoActiveAssignment } from './deliveryRunAssignmentsRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

export const DeliveryAddressMutationErrorCodes = {
    NOT_FOUND_OR_FORBIDDEN: 'delivery-address-not-found',
} as const;

export type DeliveryAddressMutationErrorCode =
    (typeof DeliveryAddressMutationErrorCodes)[keyof typeof DeliveryAddressMutationErrorCodes];

export class DeliveryAddressMutationError extends Error {
    override name = 'DeliveryAddressMutationError';

    constructor(
        readonly code: DeliveryAddressMutationErrorCode,
        message: string,
    ) {
        super(message);
    }
}

function deliveryAddressNotFound(operation: 'update' | 'delete') {
    return new DeliveryAddressMutationError(
        DeliveryAddressMutationErrorCodes.NOT_FOUND_OR_FORBIDDEN,
        `Failed to ${operation} delivery address - address not found or access denied`,
    );
}

// Get all addresses for an account (excluding soft deleted)
export function getDeliveryAddresses(
    accountId: string,
): Promise<SelectDeliveryAddress[]> {
    return storage().query.deliveryAddresses.findMany({
        where: and(
            eq(deliveryAddresses.accountId, accountId),
            isNull(deliveryAddresses.deletedAt),
        ),
        orderBy: [
            desc(deliveryAddresses.isDefault),
            desc(deliveryAddresses.createdAt),
        ],
    });
}

export function listDeliveryAddressesPage(
    accountId: string,
    page: {
        limit: number;
        after?: { id: number; isDefault: boolean; createdAt: string };
    },
) {
    return storage().query.deliveryAddresses.findMany({
        extras: {
            cursorCreatedAt:
                sql<string>`to_char(${deliveryAddresses.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_created_at',
                ),
        },
        where: and(
            eq(deliveryAddresses.accountId, accountId),
            isNull(deliveryAddresses.deletedAt),
            page.after
                ? sql`(${deliveryAddresses.isDefault}, ${deliveryAddresses.createdAt}, ${deliveryAddresses.id}) < (${page.after.isDefault}, ${page.after.createdAt}::timestamp, ${page.after.id})`
                : undefined,
        ),
        orderBy: [
            desc(deliveryAddresses.isDefault),
            desc(deliveryAddresses.createdAt),
            desc(deliveryAddresses.id),
        ],
        limit: page.limit,
    });
}

// Get a specific address by ID (must belong to account)
export function getDeliveryAddress(
    addressId: number,
    accountId: string,
    db: DatabaseClient = storage(),
): Promise<SelectDeliveryAddress | undefined> {
    return db.query.deliveryAddresses.findFirst({
        where: and(
            eq(deliveryAddresses.id, addressId),
            eq(deliveryAddresses.accountId, accountId),
            isNull(deliveryAddresses.deletedAt),
        ),
    });
}

// Get default address for an account
export function getDefaultDeliveryAddress(
    accountId: string,
): Promise<SelectDeliveryAddress | undefined> {
    return storage().query.deliveryAddresses.findFirst({
        where: and(
            eq(deliveryAddresses.accountId, accountId),
            eq(deliveryAddresses.isDefault, true),
            isNull(deliveryAddresses.deletedAt),
        ),
    });
}

// Create a new delivery address
export async function createDeliveryAddress(
    data: InsertDeliveryAddress,
): Promise<number> {
    return await withDeliveryDispatchTransaction(async (tx) => {
        // If this is set as default, unset other defaults first
        if (data.isDefault) {
            await tx
                .update(deliveryAddresses)
                .set({ isDefault: false })
                .where(
                    and(
                        eq(deliveryAddresses.accountId, data.accountId),
                        eq(deliveryAddresses.isDefault, true),
                        isNull(deliveryAddresses.deletedAt),
                    ),
                );
        }

        const result = await tx
            .insert(deliveryAddresses)
            .values(data)
            .returning({ id: deliveryAddresses.id });

        if (!result[0]?.id) {
            throw new Error('Failed to create delivery address');
        }

        return result[0].id;
    });
}

// Update a delivery address
export async function updateDeliveryAddress(
    update: UpdateDeliveryAddress,
    accountId: string,
): Promise<void> {
    await withDeliveryDispatchTransaction(async (tx) => {
        const ownedAddress = await tx.query.deliveryAddresses.findFirst({
            columns: { id: true },
            where: and(
                eq(deliveryAddresses.id, update.id),
                eq(deliveryAddresses.accountId, accountId),
                isNull(deliveryAddresses.deletedAt),
            ),
        });
        if (!ownedAddress) {
            throw deliveryAddressNotFound('update');
        }
        await assertDeliveryAddressHasNoActiveAssignment(update.id, tx);

        // If setting as default, unset other defaults first
        if (update.isDefault) {
            await tx
                .update(deliveryAddresses)
                .set({ isDefault: false })
                .where(
                    and(
                        eq(deliveryAddresses.accountId, accountId),
                        eq(deliveryAddresses.isDefault, true),
                        isNull(deliveryAddresses.deletedAt),
                    ),
                );
        }

        const result = await tx
            .update(deliveryAddresses)
            .set(update)
            .where(
                and(
                    eq(deliveryAddresses.id, update.id),
                    eq(deliveryAddresses.accountId, accountId),
                    isNull(deliveryAddresses.deletedAt),
                ),
            )
            .returning({ id: deliveryAddresses.id });

        if (!result[0]?.id) {
            throw deliveryAddressNotFound('update');
        }
    });
}

// Soft delete a delivery address
export async function deleteDeliveryAddress(
    addressId: number,
    accountId: string,
): Promise<void> {
    await withDeliveryDispatchTransaction(async (tx) => {
        const ownedAddress = await tx.query.deliveryAddresses.findFirst({
            columns: { id: true },
            where: and(
                eq(deliveryAddresses.id, addressId),
                eq(deliveryAddresses.accountId, accountId),
                isNull(deliveryAddresses.deletedAt),
            ),
        });
        if (!ownedAddress) {
            throw deliveryAddressNotFound('delete');
        }
        await assertDeliveryAddressHasNoActiveAssignment(addressId, tx);

        const result = await tx
            .update(deliveryAddresses)
            .set({
                deletedAt: new Date(),
                isDefault: false, // Can't be default if deleted
            })
            .where(
                and(
                    eq(deliveryAddresses.id, addressId),
                    eq(deliveryAddresses.accountId, accountId),
                    isNull(deliveryAddresses.deletedAt),
                ),
            )
            .returning({ id: deliveryAddresses.id });

        if (!result[0]?.id) {
            throw deliveryAddressNotFound('delete');
        }
    });
}

// Validation helper
export function validateDeliveryAddress(
    data: Partial<InsertDeliveryAddress>,
): string[] {
    const errors: string[] = [];

    if (data.contactName && data.contactName.trim().length < 1) {
        errors.push('Contact name is required');
    }

    // TODO: Removed for now, re-add if needed
    // if (
    //     data.phone &&
    //     !/^\+?[1-9]\d{1,14}$/.test(data.phone.replace(/\s/g, ''))
    // ) {
    //     errors.push('Phone number must be in E.164 format');
    // }

    if (data.street1 && data.street1.trim().length < 1) {
        errors.push('Street address is required');
    }

    if (data.city && data.city.trim().length < 1) {
        errors.push('City is required');
    }

    if (
        data.postalCode &&
        (data.postalCode.length < 3 || data.postalCode.length > 10)
    ) {
        errors.push('Postal code must be between 3 and 10 characters');
    }

    if (data.countryCode && !/^[A-Z]{2}$/.test(data.countryCode)) {
        errors.push(
            'Country code must be ISO 3166-1 alpha-2 format (e.g., HR, US)',
        );
    }

    return errors;
}
