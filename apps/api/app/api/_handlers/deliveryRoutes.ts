import {
    createDeliveryAddress,
    createDeliveryRequest,
    DeliveryAddressMutationError,
    DeliveryRunAssignmentError,
    deleteDeliveryAddress,
    getDeliveryAddress,
    getTimeSlotEffectiveClosesAt,
    type InsertDeliveryAddress,
    listCustomerDeliveryRequestsPage,
    listDeliveryAddressesPage,
    listPickupLocationsPage,
    listTimeSlotsPage,
    type TimeSlotStatus,
    TimeSlotStatuses,
    type UpdateDeliveryAddress,
    updateDeliveryAddress,
    validateDeliveryAddress,
} from '@gredice/storage';
import { z } from 'zod';
import { createDeliveryRequestCalendarEvent } from '../../../lib/delivery/calendarSync';
import { cancelDeliveryRequestForCurrentAccount } from '../../../lib/delivery/cancelDeliveryRequestForAccount';
import { customerDeliveryRequest } from '../../../lib/delivery/customerDeliveryRequest';
import {
    deliveryAddressListItemSchema,
    deliveryRequestListItemSchema,
    pickupLocationListItemSchema,
    timeSlotListItemSchema,
} from '../../../lib/delivery/deliveryPaginationSchemas';
import { authSecurity, publicSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';
import { getPostHogClient } from '../../../lib/posthog-server';

const route = defineApiRoute<{ Variables: AuthVariables }>();

// Validation schemas
const createAddressSchema = z.object({
    label: z.string().min(1).max(100),
    contactName: z.string().min(1).max(100),
    phone: z.string().min(1).max(20),
    street1: z.string().min(1).max(200),
    street2: z.string().max(200).optional(),
    city: z.string().min(1).max(100),
    postalCode: z.string().min(3).max(10),
    countryCode: z.string().length(2).default('HR'),
    isDefault: z.boolean().default(false),
});

const updateAddressSchema = z.object({
    label: z.string().min(1).max(100).optional(),
    contactName: z.string().min(1).max(100).optional(),
    phone: z.string().min(1).max(20).optional(),
    street1: z.string().min(1).max(200).optional(),
    street2: z.string().max(200).optional(),
    city: z.string().min(1).max(100).optional(),
    postalCode: z.string().min(3).max(10).optional(),
    countryCode: z.string().length(2).optional(),
    isDefault: z.boolean().optional(),
});

const createdAtCursorSchema = z.object({
    id: z.number().int().positive().max(2_147_483_647),
    createdAt: z.iso.datetime(),
});
const pickupLocationCursor = cursorCodec(
    'delivery/pickup-locations',
    createdAtCursorSchema,
);

const slotsQuerySchema = z.object({
    ...paginationQuery(),
    type: z.enum(['delivery', 'pickup']).optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    locationId: z.coerce.number().optional(),
    includeClosed: z.literal('true').optional(),
    includeArchived: z.literal('true').optional(),
});

const createRequestSchema = z.object({
    operationId: z.number(),
    slotId: z.number(),
    mode: z.enum(['delivery', 'pickup']),
    addressId: z.number().optional(),
    locationId: z.number().optional(),
    notes: z.string().max(500).optional(),
});

const cancelRequestSchema = z.object({
    cancelReason: z.string().min(1).max(50),
    note: z.string().max(500).optional(),
});

const app = {
    getAddresses: route(
        '/addresses',
        describeRoute({
            description:
                'Get active delivery addresses for the current account, default address first and then newest first.',
            security: authSecurity,
            tags: ['Delivery'],
            responses: paginationResponse(deliveryAddressListItemSchema),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec(
                `delivery/addresses/${accountId}`,
                createdAtCursorSchema.extend({ isDefault: z.boolean() }),
            );
            const rows = await listDeliveryAddressesPage(accountId, {
                limit: limit + 1,
                after: cursor === undefined ? undefined : codec.decode(cursor),
            });
            const page = cursorPage(rows, limit, (row) =>
                codec.encode({
                    id: row.id,
                    createdAt: row.cursorCreatedAt,
                    isDefault: row.isDefault,
                }),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map(
                    ({ cursorCreatedAt: _cursorCreatedAt, ...address }) =>
                        address,
                ),
            });
        },
    ),
    postAddresses: route(
        '/addresses',
        describeRoute({
            description: 'Create a new delivery address',
            security: authSecurity,
            tags: ['Delivery'],
        }),
        authValidator(['user', 'admin']),
        zValidator('json', createAddressSchema),
        async (context) => {
            const { accountId } = context.get('authContext');
            const data = context.req.valid('json');

            // Validate the address data
            const validationErrors = validateDeliveryAddress(data);
            if (validationErrors.length > 0) {
                return context.json(
                    {
                        error: 'Validation failed',
                        details: validationErrors,
                    },
                    400,
                );
            }

            const insertData: InsertDeliveryAddress = {
                ...data,
                accountId,
            };

            const addressId = await createDeliveryAddress(insertData);
            const newAddress = await getDeliveryAddress(addressId, accountId);
            (await getPostHogClient()).capture({
                distinctId: accountId,
                event: 'delivery_address_created',
                properties: {
                    city: data.city,
                    country_code: data.countryCode,
                    is_default: data.isDefault,
                },
            });
            return context.json(newAddress, 201);
        },
    ),
    patchAddressesById: route(
        '/addresses/:id',
        describeRoute({
            description: 'Update a delivery address',
            security: authSecurity,
            tags: ['Delivery'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', z.object({ id: z.coerce.number() })),
        zValidator('json', updateAddressSchema),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { id } = context.req.valid('param');
            const data = context.req.valid('json');

            // Validate the address data
            const validationErrors = validateDeliveryAddress(data);
            if (validationErrors.length > 0) {
                return context.json(
                    {
                        error: 'Validation failed',
                        details: validationErrors,
                    },
                    400,
                );
            }

            const updateData: UpdateDeliveryAddress = {
                id,
                ...data,
            };

            try {
                await updateDeliveryAddress(updateData, accountId);
            } catch (error) {
                if (error instanceof DeliveryAddressMutationError) {
                    return context.json(
                        {
                            error: 'Adresa nije pronađena.',
                            code: error.code,
                        },
                        404,
                    );
                }
                if (error instanceof DeliveryRunAssignmentError) {
                    return context.json(
                        {
                            error: 'Adresa je dio aktivne dostavne rute. Najprije dovrši ili napusti rutu.',
                            code: error.code,
                        },
                        409,
                    );
                }
                throw error;
            }
            const updatedAddress = await getDeliveryAddress(id, accountId);
            return context.json(updatedAddress);
        },
    ),
    deleteAddressesById: route(
        '/addresses/:id',
        describeRoute({
            description: 'Delete a delivery address',
            security: authSecurity,
            tags: ['Delivery'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', z.object({ id: z.coerce.number() })),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { id } = context.req.valid('param');

            try {
                await deleteDeliveryAddress(id, accountId);
            } catch (error) {
                if (error instanceof DeliveryAddressMutationError) {
                    return context.json(
                        {
                            error: 'Adresa nije pronađena.',
                            code: error.code,
                        },
                        404,
                    );
                }
                if (error instanceof DeliveryRunAssignmentError) {
                    return context.json(
                        {
                            error: 'Adresa je dio aktivne dostavne rute. Najprije dovrši ili napusti rutu.',
                            code: error.code,
                        },
                        409,
                    );
                }
                throw error;
            }
            return context.json({ success: true });
        },
    ),
    getPickupLocations: route(
        '/pickup-locations',
        describeRoute({
            description: 'Get active pickup locations, newest first.',
            security: publicSecurity,
            tags: ['Delivery'],
            responses: paginationResponse(pickupLocationListItemSchema),
        }),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { limit, cursor } = context.req.valid('query');
            const rows = await listPickupLocationsPage({
                limit: limit + 1,
                after:
                    cursor === undefined
                        ? undefined
                        : pickupLocationCursor.decode(cursor),
            });
            const page = cursorPage(rows, limit, (row) =>
                pickupLocationCursor.encode({
                    id: row.id,
                    createdAt: row.cursorCreatedAt,
                }),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map(
                    ({ cursorCreatedAt: _cursorCreatedAt, ...location }) =>
                        location,
                ),
            });
        },
    ),
    getSlots: route(
        '/slots',
        describeRoute({
            description:
                'Get time slots in ascending start-time order, with time range, location, and status filters. When the dates are omitted, the range is the next 14 days from the first request.',
            security: publicSecurity,
            tags: ['Delivery'],
            responses: paginationResponse(timeSlotListItemSchema),
        }),
        zValidator('query', slotsQuerySchema),
        async (context) => {
            const {
                type,
                from,
                to,
                locationId,
                includeClosed,
                includeArchived,
                limit,
                cursor,
            } = context.req.valid('query');
            const codec = cursorCodec(
                JSON.stringify([
                    'delivery/slots',
                    type,
                    from,
                    to,
                    locationId,
                    includeClosed,
                    includeArchived,
                ]),
                z.object({
                    id: z.number().int().positive().max(2_147_483_647),
                    startAt: z.iso.datetime(),
                    from: z.iso.datetime(),
                    to: z.iso.datetime(),
                }),
            );
            const after =
                cursor === undefined ? undefined : codec.decode(cursor);
            const now = Date.now();
            const fromDate = new Date(from ?? after?.from ?? now);
            const toDate = new Date(
                to ?? after?.to ?? now + 14 * 24 * 60 * 60 * 1000,
            );
            const statuses: TimeSlotStatus[] = [TimeSlotStatuses.SCHEDULED];

            if (includeClosed) {
                statuses.push(TimeSlotStatuses.CLOSED);
            }

            if (includeArchived) {
                statuses.push(TimeSlotStatuses.ARCHIVED);
            }

            const rows = await listTimeSlotsPage(
                {
                    type,
                    locationId,
                    fromDate,
                    toDate,
                    status: statuses,
                },
                { limit: limit + 1, after },
            );
            const page = cursorPage(rows, limit, (row) =>
                codec.encode({
                    id: row.id,
                    startAt: row.cursorStartAt,
                    from: fromDate.toISOString(),
                    to: toDate.toISOString(),
                }),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map(
                    ({ cursorStartAt: _cursorStartAt, ...slot }) => ({
                        ...slot,
                        effectiveClosesAt: getTimeSlotEffectiveClosesAt(slot),
                    }),
                ),
            });
        },
    ),
    getRequests: route(
        '/requests',
        describeRoute({
            description:
                'Get delivery requests for the current account, newest first.',
            security: authSecurity,
            tags: ['Delivery'],
            responses: paginationResponse(deliveryRequestListItemSchema),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec(
                `delivery/requests/${accountId}`,
                createdAtCursorSchema.extend({ id: z.string().min(1) }),
            );
            const rows = await listCustomerDeliveryRequestsPage(accountId, {
                limit: limit + 1,
                after: cursor === undefined ? undefined : codec.decode(cursor),
            });
            const page = cursorPage(rows, limit, (row) =>
                codec.encode(row.position),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.flatMap(({ request }) => {
                    const publicRequest = customerDeliveryRequest(request);
                    return publicRequest ? [publicRequest] : [];
                }),
            });
        },
    ),
    postRequests: route(
        '/requests',
        describeRoute({
            description: 'Create a new delivery request',
            security: authSecurity,
            tags: ['Delivery'],
        }),
        authValidator(['user', 'admin']),
        zValidator('json', createRequestSchema),
        async (context) => {
            const { accountId } = context.get('authContext');
            const data = context.req.valid('json');

            try {
                const requestId = await createDeliveryRequest({
                    ...data,
                    accountId,
                });

                void createDeliveryRequestCalendarEvent(requestId);

                return context.json({ id: requestId }, 201);
            } catch (error) {
                console.error('Failed to create delivery request:', error);
                const errorMessage =
                    error instanceof Error ? error.message : 'Unknown error';

                if (errorMessage.endsWith('or access denied')) {
                    return context.json(
                        { error: 'Delivery resource not found' },
                        404,
                    );
                }

                return context.json(
                    {
                        error: 'Failed to create delivery request',
                        details: errorMessage,
                    },
                    500,
                );
            }
        },
    ),
    patchRequestsByIdCancel: route(
        '/requests/:id/cancel',
        describeRoute({
            description: 'Cancel a delivery request',
            security: authSecurity,
            tags: ['Delivery'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', z.object({ id: z.string().uuid() })),
        zValidator('json', cancelRequestSchema),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            const { id } = context.req.valid('param');
            const { cancelReason, note } = context.req.valid('json');

            try {
                // TODO: Move to service
                // TODO: Add email notification for delivery cancellation
                await cancelDeliveryRequestForCurrentAccount({
                    requestId: id,
                    accountId,
                    actorUserId: userId,
                    cancelReason,
                    note,
                });
                return context.json({ success: true });
            } catch (error) {
                console.error('Failed to cancel delivery request:', error);
                const errorMessage =
                    error instanceof Error ? error.message : 'Unknown error';

                // Handle specific error cases
                if (errorMessage.includes('cutoff time has passed')) {
                    return context.json(
                        {
                            error: 'CUTOFF_EXPIRED',
                            message: errorMessage,
                        },
                        400,
                    );
                }

                if (errorMessage === 'Delivery request not found') {
                    return context.json(
                        { error: 'Delivery request not found' },
                        404,
                    );
                }

                return context.json(
                    {
                        error: 'Failed to cancel delivery request',
                        details: errorMessage,
                    },
                    500,
                );
            }
        },
    ),
};

export default app;
