import { and, asc, desc, eq, gt, inArray, lte, ne, or } from 'drizzle-orm';
import { advent2026OutletCouponDiscountPercent } from '../adventCampaignContract';
import { bustPublicOutletOffersCache } from '../cache/grediceCached';
import {
    type PublicReadCacheObservation,
    publicReadCached,
} from '../cache/publicReadCache';
import {
    type InsertOutletOffer,
    type OutletOfferReservationStatus,
    type OutletOfferStatus,
    outletOfferReservations,
    outletOffers,
    type SelectOutletOffer,
    type SelectOutletOfferReservation,
    shoppingCartItems,
    shoppingCarts,
} from '../schema';
import { storage } from '../storage';
import {
    getAdventOutletCouponOptions,
    recordAdventOutletCouponReservation,
} from './adventOutletCouponsRepo';
import { withCheckoutCartItemLock } from './checkoutCartItemLock';
import {
    assertNoActiveStripeCheckoutAttempt,
    getActiveStripeCheckoutAttempt,
} from './stripeCheckoutAttemptRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

export const OUTLET_RESERVATION_HOLD_MINUTES = 15;

export class OutletOfferUnavailableError extends Error {
    constructor(message = 'Outlet offer is not available.') {
        super(message);
        this.name = 'OutletOfferUnavailableError';
    }
}

export class OutletReservationUnavailableError extends Error {
    constructor(message = 'Outlet reservation is not available.') {
        super(message);
        this.name = 'OutletReservationUnavailableError';
    }
}

export class OutletOfferIdentityImmutableError extends Error {
    override readonly name = 'OutletOfferIdentityImmutableError';

    constructor(readonly offerId: number) {
        super('An outlet offer with reservation history cannot change plant.');
    }
}

type ReserveOutletOfferOptions = {
    offerId: number;
    accountId: string;
    cartId: number;
    cartItemId: number;
    quantity?: number;
    now?: Date;
    holdMinutes?: number;
    checkoutHold?: boolean;
    db?: TransactionClient;
};

export type OutletOfferWithAvailability = SelectOutletOffer & {
    reservedQuantity: number;
    soldQuantity: number;
    remainingQuantity: number;
};

function addMinutes(date: Date, minutes: number) {
    return new Date(date.getTime() + minutes * 60 * 1000);
}

function activeOfferWhere(now: Date) {
    return and(
        eq(outletOffers.isDeleted, false),
        eq(outletOffers.status, 'published'),
        lte(outletOffers.startAt, now),
        gt(outletOffers.endAt, now),
    );
}

type AvailabilityReservation = Pick<
    SelectOutletOfferReservation,
    | 'cartId'
    | 'cartItemId'
    | 'holdExpiresAt'
    | 'id'
    | 'outletOfferId'
    | 'quantity'
    | 'status'
>;

function countQuantity(
    reservations: readonly AvailabilityReservation[],
    now: Date,
    status: OutletOfferReservationStatus,
    protectedReservationIds: ReadonlySet<number> = new Set(),
) {
    return reservations.reduce((sum, reservation) => {
        if (reservation.status !== status) {
            return sum;
        }

        if (
            status === 'held' &&
            reservation.holdExpiresAt.getTime() <= now.getTime() &&
            !protectedReservationIds.has(reservation.id)
        ) {
            return sum;
        }

        return sum + reservation.quantity;
    }, 0);
}

function withAvailability(
    offer: SelectOutletOffer,
    reservations: readonly AvailabilityReservation[],
    now: Date,
    protectedReservationIds: ReadonlySet<number>,
): OutletOfferWithAvailability {
    const reservedQuantity = countQuantity(
        reservations,
        now,
        'held',
        protectedReservationIds,
    );
    const soldQuantity = countQuantity(reservations, now, 'converted');
    return {
        ...offer,
        reservedQuantity,
        soldQuantity,
        remainingQuantity: Math.max(
            0,
            offer.quantity - reservedQuantity - soldQuantity,
        ),
    };
}

type InventoryObservation = PublicReadCacheObservation & {
    neonQueries: number;
};

async function getReservationsForOfferIds(
    offerIds: number[],
    db: DatabaseClient = storage(),
    observation?: InventoryObservation,
) {
    if (offerIds.length === 0) {
        return [];
    }

    if (observation) observation.neonQueries++;
    return db.query.outletOfferReservations.findMany({
        columns: {
            id: true,
            cartId: true,
            cartItemId: true,
            outletOfferId: true,
            quantity: true,
            holdExpiresAt: true,
            status: true,
        },
        where: and(
            inArray(outletOfferReservations.outletOfferId, offerIds),
            inArray(outletOfferReservations.status, ['held', 'converted']),
        ),
    });
}

async function getActiveAttemptProtectedReservationIds(
    reservations: readonly AvailabilityReservation[],
    now: Date | undefined,
    db: DatabaseClient,
    observation?: InventoryObservation,
) {
    const expiredHeldReservationsByCartId = new Map<
        number,
        Map<number, AvailabilityReservation>
    >();
    for (const reservation of reservations) {
        if (
            reservation.status !== 'held' ||
            (now !== undefined &&
                reservation.holdExpiresAt.getTime() > now.getTime())
        ) {
            continue;
        }
        const cartReservations =
            expiredHeldReservationsByCartId.get(reservation.cartId) ??
            new Map<number, AvailabilityReservation>();
        cartReservations.set(reservation.id, reservation);
        expiredHeldReservationsByCartId.set(
            reservation.cartId,
            cartReservations,
        );
    }

    const protectedReservationIds = new Set<number>();
    const cartIds = [...expiredHeldReservationsByCartId.keys()].sort(
        (left, right) => left - right,
    );
    for (const cartId of cartIds) {
        // One checkout event SELECT per distinct cart with a held reservation.
        if (observation) observation.neonQueries++;
        const activeAttempt = await getActiveStripeCheckoutAttempt(cartId, db);
        if (!activeAttempt) {
            continue;
        }
        const cartReservations = expiredHeldReservationsByCartId.get(cartId);
        if (!cartReservations) {
            continue;
        }
        for (const item of activeAttempt.snapshot.items) {
            if (!item.outlet) {
                continue;
            }
            const reservation = cartReservations.get(item.outlet.reservationId);
            if (
                reservation?.cartItemId === item.id &&
                reservation.outletOfferId === item.outlet.offerId
            ) {
                protectedReservationIds.add(reservation.id);
            }
        }
    }
    return protectedReservationIds;
}

export async function createOutletOffer(
    data: Omit<
        InsertOutletOffer,
        'id' | 'createdAt' | 'updatedAt' | 'isDeleted'
    >,
    db?: DatabaseClient,
) {
    const [created] = await (db ?? storage())
        .insert(outletOffers)
        .values(data)
        .returning({ id: outletOffers.id });

    if (!db && data.status === 'published') {
        await bustPublicOutletOffersCache();
    }
    return created.id;
}

export async function updateOutletOffer(
    id: number,
    data: Partial<
        Omit<InsertOutletOffer, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted'>
    >,
) {
    await storage().transaction(async (db) => {
        const [offer] = await db
            .select({
                id: outletOffers.id,
                plantSortId: outletOffers.plantSortId,
            })
            .from(outletOffers)
            .where(eq(outletOffers.id, id))
            .for('update')
            .limit(1);
        if (!offer) {
            return;
        }
        if (
            data.plantSortId !== undefined &&
            data.plantSortId !== offer.plantSortId
        ) {
            const reservation =
                await db.query.outletOfferReservations.findFirst({
                    columns: { id: true },
                    where: eq(outletOfferReservations.outletOfferId, id),
                });
            if (reservation) {
                throw new OutletOfferIdentityImmutableError(id);
            }
        }
        await db.update(outletOffers).set(data).where(eq(outletOffers.id, id));
    });
    await bustPublicOutletOffersCache();
}

export async function getOutletOffer(
    id: number,
    now = new Date(),
    db: DatabaseClient = storage(),
) {
    const offer = await db.query.outletOffers.findFirst({
        where: and(eq(outletOffers.id, id), eq(outletOffers.isDeleted, false)),
    });
    if (!offer) {
        return null;
    }

    const reservations = await getReservationsForOfferIds([offer.id], db);
    const protectedReservationIds =
        await getActiveAttemptProtectedReservationIds(reservations, now, db);
    return withAvailability(offer, reservations, now, protectedReservationIds);
}

export async function getOutletOfferReservation(
    id: number,
    db: DatabaseClient = storage(),
) {
    return db.query.outletOfferReservations.findFirst({
        where: eq(outletOfferReservations.id, id),
    });
}

export async function getOutletOfferReservationForCartItem(
    cartItemId: number,
    db: DatabaseClient = storage(),
) {
    return db.query.outletOfferReservations.findFirst({
        where: and(
            eq(outletOfferReservations.cartItemId, cartItemId),
            ne(outletOfferReservations.status, 'released'),
        ),
        orderBy: (table, { desc }) => [desc(table.createdAt), desc(table.id)],
        with: {
            outletOffer: true,
        },
    });
}

export async function getOutletOfferReservationsForOffer(
    offerId: number,
    db: DatabaseClient = storage(),
) {
    return db.query.outletOfferReservations.findMany({
        where: eq(outletOfferReservations.outletOfferId, offerId),
        orderBy: (table, { desc }) => [desc(table.createdAt), desc(table.id)],
    });
}

export async function getOutletOfferReservationsForCartItems(
    cartItemIds: number[],
    db: DatabaseClient = storage(),
) {
    if (cartItemIds.length === 0) {
        return [];
    }

    return db.query.outletOfferReservations.findMany({
        where: and(
            inArray(outletOfferReservations.cartItemId, cartItemIds),
            ne(outletOfferReservations.status, 'released'),
        ),
        orderBy: (table, { desc }) => [desc(table.createdAt), desc(table.id)],
        with: {
            outletOffer: true,
        },
    });
}

export async function getOutletOffers({
    includeSoldOut = false,
    includeUnavailable = false,
    statuses,
    now = new Date(),
    db = storage(),
}: {
    includeSoldOut?: boolean;
    includeUnavailable?: boolean;
    statuses?: OutletOfferStatus[];
    now?: Date;
    db?: DatabaseClient;
} = {}) {
    const offers = await db.query.outletOffers.findMany({
        where: and(
            eq(outletOffers.isDeleted, false),
            statuses?.length
                ? inArray(outletOffers.status, statuses)
                : includeUnavailable
                  ? undefined
                  : activeOfferWhere(now),
        ),
        orderBy: (table, { asc, desc }) => [
            asc(table.endAt),
            desc(table.createdAt),
        ],
        with: {
            plantSort: true,
        },
    });

    const reservations = await getReservationsForOfferIds(
        offers.map((offer) => offer.id),
        db,
    );
    const protectedReservationIds =
        await getActiveAttemptProtectedReservationIds(reservations, now, db);
    const reservationsByOfferId = new Map<number, AvailabilityReservation[]>();
    for (const reservation of reservations) {
        const offerReservations =
            reservationsByOfferId.get(reservation.outletOfferId) ?? [];
        offerReservations.push(reservation);
        reservationsByOfferId.set(reservation.outletOfferId, offerReservations);
    }

    const offersWithAvailability = offers.map((offer) =>
        withAvailability(
            offer,
            reservationsByOfferId.get(offer.id) ?? [],
            now,
            protectedReservationIds,
        ),
    );

    return includeUnavailable || includeSoldOut || statuses?.length
        ? offersWithAvailability
        : offersWithAvailability.filter((offer) => offer.remainingQuantity > 0);
}

// Keep only public offer fields and anonymous quantity/deadline pairs in Redis.
// Stripe protects a held reservation until an explicit checkout event releases it.
async function readPublicOutletInventory(observation?: InventoryObservation) {
    const db = storage();
    if (observation) observation.neonQueries++;
    const offers = await db.query.outletOffers.findMany({
        columns: {
            id: true,
            plantSortId: true,
            sowingDate: true,
            initialPlantStatus: true,
            imageUrls: true,
            outletPriceCents: true,
            comparePriceCents: true,
            quantity: true,
            startAt: true,
            endAt: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            isDeleted: true,
        },
        where: and(
            eq(outletOffers.isDeleted, false),
            eq(outletOffers.status, 'published'),
            gt(outletOffers.endAt, new Date()),
        ),
        orderBy: [asc(outletOffers.endAt), desc(outletOffers.createdAt)],
    });
    const reservations = await getReservationsForOfferIds(
        offers.map((offer) => offer.id),
        db,
        observation,
    );
    const protectedIds = await getActiveAttemptProtectedReservationIds(
        reservations,
        undefined,
        db,
        observation,
    );
    const inventory = offers.map((offer) => ({
        offer,
        soldQuantity: 0,
        holds: [] as { quantity: number; expiresAt: Date | null }[],
    }));
    const byId = new Map(inventory.map((item) => [item.offer.id, item]));
    for (const reservation of reservations) {
        const item = byId.get(reservation.outletOfferId);
        if (!item) continue;
        if (reservation.status === 'converted')
            item.soldQuantity += reservation.quantity;
        if (reservation.status === 'held')
            item.holds.push({
                quantity: reservation.quantity,
                expiresAt: protectedIds.has(reservation.id)
                    ? null
                    : reservation.holdExpiresAt,
            });
    }
    return inventory;
}

export function publicOutletOffersAt(
    inventory: Awaited<ReturnType<typeof readPublicOutletInventory>>,
    now: Date,
    includeSoldOut: boolean,
) {
    return inventory.flatMap(({ offer, soldQuantity, holds }) => {
        if (
            offer.isDeleted ||
            offer.status !== 'published' ||
            offer.startAt > now ||
            offer.endAt <= now
        )
            return [];
        const reservedQuantity = holds.reduce(
            (sum, hold) =>
                sum +
                (hold.expiresAt === null || hold.expiresAt > now
                    ? hold.quantity
                    : 0),
            0,
        );
        const remainingQuantity = Math.max(
            0,
            offer.quantity - reservedQuantity - soldQuantity,
        );
        return remainingQuantity || includeSoldOut
            ? [{ ...offer, reservedQuantity, soldQuantity, remainingQuantity }]
            : [];
    });
}

function recordInventoryRead(
    { outcome: cache, neonQueries }: InventoryObservation,
    success: boolean,
) {
    try {
        console.info(
            'outlet.inventory',
            JSON.stringify({ cache, neonQueries, success }),
        );
    } catch {
        // Logging must not change availability or mask a failed read.
    }
}

export async function getPublicOutletOffers({ includeSoldOut = false } = {}) {
    const observation: InventoryObservation | undefined =
        process.env.VERCEL_ENV === 'production'
            ? { outcome: 'fallback', neonQueries: 0 }
            : undefined;
    let success = false;
    try {
        const inventory = await publicReadCached(
            'outlet-public-inventory:v1',
            () => readPublicOutletInventory(observation),
            ['outlet_offers', 'outlet_offer_reservations', 'events:outlet'],
            undefined,
            undefined,
            observation,
        );
        const offers = publicOutletOffersAt(
            inventory,
            new Date(),
            includeSoldOut,
        );
        success = true;
        return offers;
    } finally {
        if (observation) recordInventoryRead(observation, success);
    }
}

async function lockOutletOffers(
    offerIds: readonly number[],
    db: TransactionClient,
) {
    const uniqueOfferIds = [...new Set(offerIds)].sort(
        (left, right) => left - right,
    );
    if (uniqueOfferIds.length === 0) {
        return [];
    }
    return db
        .select()
        .from(outletOffers)
        .where(inArray(outletOffers.id, uniqueOfferIds))
        .orderBy(asc(outletOffers.id))
        .for('update');
}

async function findCurrentOutletReservation(
    cartItemId: number,
    db: DatabaseClient,
) {
    return db.query.outletOfferReservations.findFirst({
        where: and(
            eq(outletOfferReservations.cartItemId, cartItemId),
            ne(outletOfferReservations.status, 'released'),
        ),
        orderBy: (table, { desc }) => [desc(table.createdAt), desc(table.id)],
    });
}

async function lockOutletReservationsForSwitch({
    existingReservationId,
    targetOfferId,
    db,
}: {
    existingReservationId?: number;
    targetOfferId: number;
    db: TransactionClient;
}) {
    const targetCapacityWhere = and(
        eq(outletOfferReservations.outletOfferId, targetOfferId),
        inArray(outletOfferReservations.status, ['held', 'converted']),
    );
    return db
        .select()
        .from(outletOfferReservations)
        .where(
            existingReservationId
                ? or(
                      eq(outletOfferReservations.id, existingReservationId),
                      targetCapacityWhere,
                  )
                : targetCapacityWhere,
        )
        .orderBy(asc(outletOfferReservations.id))
        .for('update');
}

async function getReservedAndConvertedQuantities({
    reservations,
    now,
    excludeReservationId,
    db,
}: {
    reservations: readonly AvailabilityReservation[];
    now: Date;
    excludeReservationId?: number;
    db: TransactionClient;
}) {
    const capacityReservations = excludeReservationId
        ? reservations.filter(
              (reservation) => reservation.id !== excludeReservationId,
          )
        : reservations;
    const protectedReservationIds =
        await getActiveAttemptProtectedReservationIds(
            capacityReservations,
            now,
            db,
        );
    return {
        reservedQuantity: countQuantity(
            capacityReservations,
            now,
            'held',
            protectedReservationIds,
        ),
        soldQuantity: countQuantity(capacityReservations, now, 'converted'),
    };
}

async function reserveOutletOfferInTransaction(
    {
        offerId,
        accountId,
        cartId,
        cartItemId,
        quantity = 1,
        now = new Date(),
        holdMinutes = OUTLET_RESERVATION_HOLD_MINUTES,
        checkoutHold = false,
    }: ReserveOutletOfferOptions,
    tx: TransactionClient,
) {
    if (quantity <= 0) {
        throw new OutletOfferUnavailableError(
            'Outlet reservation quantity must be positive.',
        );
    }

    const cartItem = await tx.query.shoppingCartItems.findFirst({
        columns: {
            cartId: true,
            entityId: true,
            entityTypeName: true,
            isDeleted: true,
        },
        where: eq(shoppingCartItems.id, cartItemId),
    });
    if (
        !cartItem ||
        cartItem.isDeleted ||
        cartItem.cartId !== cartId ||
        cartItem.entityTypeName !== 'plantSort'
    ) {
        throw new OutletOfferUnavailableError(
            'Outlet offer does not match the cart item.',
        );
    }

    // Discover the source before taking database row locks, then keep the
    // global order: all touched offers by ID, followed by all reservations by
    // ID. The outer checkout-item and cart locks stabilize this cart item.
    const discoveredReservation = await findCurrentOutletReservation(
        cartItemId,
        tx,
    );
    const lockedOffers = await lockOutletOffers(
        [offerId, discoveredReservation?.outletOfferId].filter(
            (id): id is number => id !== undefined,
        ),
        tx,
    );
    const offer = lockedOffers.find((candidate) => candidate.id === offerId);
    if (!offer || offer.isDeleted || offer.status !== 'published') {
        throw new OutletOfferUnavailableError();
    }
    if (offer.startAt.getTime() > now.getTime()) {
        throw new OutletOfferUnavailableError('Outlet offer has not started.');
    }
    if (offer.endAt.getTime() <= now.getTime()) {
        throw new OutletOfferUnavailableError('Outlet offer has expired.');
    }
    if (cartItem.entityId !== offer.plantSortId.toString()) {
        throw new OutletOfferUnavailableError(
            'Outlet offer does not match the cart item.',
        );
    }

    const lockedReservations = await lockOutletReservationsForSwitch({
        existingReservationId: discoveredReservation?.id,
        targetOfferId: offerId,
        db: tx,
    });
    const lockedExistingReservation = discoveredReservation
        ? lockedReservations.find(
              (reservation) => reservation.id === discoveredReservation.id,
          )
        : undefined;
    if (
        discoveredReservation &&
        (!lockedExistingReservation ||
            lockedExistingReservation.accountId !== accountId ||
            lockedExistingReservation.cartId !== cartId ||
            lockedExistingReservation.cartItemId !== cartItemId ||
            lockedExistingReservation.outletOfferId !==
                discoveredReservation.outletOfferId)
    ) {
        throw new OutletReservationUnavailableError(
            'Outlet reservation changed while switching offers.',
        );
    }
    const existingReservation =
        lockedExistingReservation?.status === 'released'
            ? undefined
            : lockedExistingReservation;

    if (existingReservation?.status === 'converted') {
        throw new OutletReservationUnavailableError(
            'Outlet reservation is already converted.',
        );
    }

    const couponOptions = await getAdventOutletCouponOptions({
        accountId,
        existingReservationId: existingReservation?.id,
        now,
        tx,
    });
    const existingCoupon = couponOptions?.existingCoupon;
    const validExistingCoupon =
        existingCoupon &&
        quantity === 1 &&
        Date.parse(existingCoupon.expiresAt) > now.getTime()
            ? existingCoupon
            : undefined;
    const shouldReleaseExisting =
        existingReservation &&
        (existingReservation.outletOfferId !== offerId ||
            (existingCoupon && !validExistingCoupon));
    if (shouldReleaseExisting) {
        await tx
            .update(outletOfferReservations)
            .set({ status: 'released', releasedAt: now })
            .where(eq(outletOfferReservations.id, existingReservation.id));
    }

    const reusableReservation = shouldReleaseExisting
        ? undefined
        : existingReservation;
    const { reservedQuantity, soldQuantity } =
        await getReservedAndConvertedQuantities({
            reservations: lockedReservations.filter(
                (reservation) => reservation.outletOfferId === offerId,
            ),
            now,
            excludeReservationId: existingReservation?.id,
            db: tx,
        });
    const remainingQuantity = offer.quantity - reservedQuantity - soldQuantity;
    if (remainingQuantity < quantity) {
        throw new OutletOfferUnavailableError('Outlet offer is sold out.');
    }

    const coupon =
        quantity === 1
            ? (validExistingCoupon ?? couponOptions?.availableCoupon)
            : undefined;
    const selectedCoupon = reusableReservation ? existingCoupon : coupon;
    const ordinaryHoldExpiry = addMinutes(now, holdMinutes);
    // A card checkout started before coupon expiry needs the full session
    // hold. Normal cart holds end at the coupon deadline.
    const holdExpiresAt =
        selectedCoupon && !checkoutHold
            ? new Date(
                  Math.min(
                      ordinaryHoldExpiry.getTime(),
                      Date.parse(selectedCoupon.expiresAt),
                  ),
              )
            : ordinaryHoldExpiry;
    if (reusableReservation) {
        const [updated] = await tx
            .update(outletOfferReservations)
            .set({
                quantity,
                holdExpiresAt,
                status: 'held',
                releasedAt: null,
            })
            .where(eq(outletOfferReservations.id, reusableReservation.id))
            .returning();

        return updated;
    }

    const [created] = await tx
        .insert(outletOfferReservations)
        .values({
            outletOfferId: offerId,
            accountId,
            cartId,
            cartItemId,
            quantity,
            holdExpiresAt,
            status: 'held',
            heldOutletPriceCents: coupon
                ? Math.round(
                      (offer.outletPriceCents *
                          (100 - advent2026OutletCouponDiscountPercent)) /
                          100,
                  )
                : offer.outletPriceCents,
            heldComparePriceCents: offer.comparePriceCents,
            heldSowingDate: offer.sowingDate,
            heldInitialPlantStatus: offer.initialPlantStatus,
        })
        .returning();

    if (created && coupon) {
        await recordAdventOutletCouponReservation({
            accountId,
            day: coupon.day,
            expiresAt: coupon.expiresAt,
            reservationId: created.id,
            tx,
        });
    }

    return created;
}

async function lockCartAndAssertOutletMutationAllowed(
    cartId: number,
    db: TransactionClient,
) {
    const [cart] = await db
        .select({
            accountId: shoppingCarts.accountId,
            id: shoppingCarts.id,
            isDeleted: shoppingCarts.isDeleted,
            status: shoppingCarts.status,
        })
        .from(shoppingCarts)
        .where(eq(shoppingCarts.id, cartId))
        .for('update')
        .limit(1);
    if (!cart || cart.isDeleted || cart.status !== 'new') {
        throw new OutletReservationUnavailableError(
            'Outlet reservation cart is no longer mutable.',
        );
    }
    await assertNoActiveStripeCheckoutAttempt(cartId, db);
    return cart;
}

export async function reserveOutletOffer(options: ReserveOutletOfferOptions) {
    if (options.db) {
        return reserveOutletOfferInTransaction(options, options.db);
    }

    return withCheckoutCartItemLock(options.cartItemId, async (tx) => {
        const cart = await lockCartAndAssertOutletMutationAllowed(
            options.cartId,
            tx,
        );
        const item = await tx.query.shoppingCartItems.findFirst({
            columns: { cartId: true, isDeleted: true },
            where: eq(shoppingCartItems.id, options.cartItemId),
        });
        if (
            cart.accountId !== options.accountId ||
            !item ||
            item.cartId !== options.cartId ||
            item.isDeleted
        ) {
            throw new OutletReservationUnavailableError(
                'Outlet reservation cart is no longer mutable.',
            );
        }
        return reserveOutletOfferInTransaction(options, tx);
    });
}

async function releaseHeldOutletReservations(
    {
        cartId,
        cartItemId,
        now,
    }: {
        cartId?: number;
        cartItemId?: number;
        now: Date;
    },
    db: TransactionClient,
) {
    if (cartId === undefined && cartItemId === undefined) {
        throw new TypeError('An outlet reservation release scope is required.');
    }
    const reservations = await db
        .select({ id: outletOfferReservations.id })
        .from(outletOfferReservations)
        .where(
            and(
                cartId !== undefined
                    ? eq(outletOfferReservations.cartId, cartId)
                    : undefined,
                cartItemId !== undefined
                    ? eq(outletOfferReservations.cartItemId, cartItemId)
                    : undefined,
                eq(outletOfferReservations.status, 'held'),
            ),
        )
        .orderBy(asc(outletOfferReservations.id))
        .for('update');
    if (reservations.length === 0) {
        return [];
    }
    return db
        .update(outletOfferReservations)
        .set({
            status: 'released',
            releasedAt: now,
        })
        .where(
            and(
                inArray(
                    outletOfferReservations.id,
                    reservations.map((reservation) => reservation.id),
                ),
                eq(outletOfferReservations.status, 'held'),
            ),
        )
        .returning({ id: outletOfferReservations.id });
}

export async function releaseOutletReservationForCartItem(
    cartItemId: number,
    now = new Date(),
    db?: TransactionClient,
) {
    if (db) {
        return releaseHeldOutletReservations({ cartItemId, now }, db);
    }
    return withCheckoutCartItemLock(cartItemId, async (tx) => {
        const item = await tx.query.shoppingCartItems.findFirst({
            columns: { cartId: true },
            where: eq(shoppingCartItems.id, cartItemId),
        });
        if (!item) {
            return;
        }
        await lockCartAndAssertOutletMutationAllowed(item.cartId, tx);
        await releaseHeldOutletReservations({ cartItemId, now }, tx);
    });
}

export async function releaseOutletReservationsForCart(
    cartId: number,
    now = new Date(),
    db?: TransactionClient,
) {
    if (db) {
        await releaseHeldOutletReservations({ cartId, now }, db);
        return;
    }
    await storage().transaction(async (tx) => {
        await lockCartAndAssertOutletMutationAllowed(cartId, tx);
        await releaseHeldOutletReservations({ cartId, now }, tx);
    });
}

export async function convertOutletReservationForCartItem(
    cartItemId: number,
    now = new Date(),
    db?: TransactionClient,
) {
    const convert = async (tx: TransactionClient) => {
        const reservation = await tx.query.outletOfferReservations.findFirst({
            where: and(
                eq(outletOfferReservations.cartItemId, cartItemId),
                ne(outletOfferReservations.status, 'released'),
            ),
            orderBy: (table, { desc }) => [
                desc(table.createdAt),
                desc(table.id),
            ],
        });

        if (!reservation) {
            throw new OutletReservationUnavailableError(
                'Outlet reservation not found.',
            );
        }

        if (reservation.status === 'converted') {
            return reservation;
        }

        if (reservation.holdExpiresAt.getTime() <= now.getTime()) {
            const activeAttempt = await getActiveStripeCheckoutAttempt(
                reservation.cartId,
                tx,
            );
            const capturedByBoundAttempt =
                Boolean(activeAttempt?.sessionId) &&
                activeAttempt?.snapshot.items.some(
                    (item) =>
                        item.id === cartItemId &&
                        item.outlet?.reservationId === reservation.id,
                );
            if (!capturedByBoundAttempt) {
                throw new OutletReservationUnavailableError(
                    'Outlet reservation has expired.',
                );
            }
        }

        const [updated] = await tx
            .update(outletOfferReservations)
            .set({
                status: 'converted',
                convertedAt: now,
            })
            .where(eq(outletOfferReservations.id, reservation.id))
            .returning();

        return updated;
    };

    return db ? convert(db) : withCheckoutCartItemLock(cartItemId, convert);
}

export async function expireOutletReservations(
    now = new Date(),
    db?: TransactionClient,
) {
    const database = db ?? storage();
    const candidates = await database
        .select({
            cartId: outletOfferReservations.cartId,
            cartItemId: outletOfferReservations.cartItemId,
            id: outletOfferReservations.id,
        })
        .from(outletOfferReservations)
        .where(
            and(
                eq(outletOfferReservations.status, 'held'),
                lte(outletOfferReservations.holdExpiresAt, now),
            ),
        )
        .orderBy(
            asc(outletOfferReservations.cartItemId),
            asc(outletOfferReservations.id),
        );

    const releasedIds: number[] = [];
    for (const candidate of candidates) {
        const release = async (tx: TransactionClient) => {
            const [reservation] = await tx
                .select()
                .from(outletOfferReservations)
                .where(eq(outletOfferReservations.id, candidate.id))
                .for('update')
                .limit(1);
            if (
                reservation?.status !== 'held' ||
                reservation.holdExpiresAt.getTime() > now.getTime()
            ) {
                return undefined;
            }
            const activeAttempt = await getActiveStripeCheckoutAttempt(
                candidate.cartId,
                tx,
            );
            if (
                activeAttempt?.snapshot.items.some(
                    (item) =>
                        item.id === candidate.cartItemId &&
                        item.outlet?.reservationId === candidate.id,
                )
            ) {
                return undefined;
            }
            const [released] = await tx
                .update(outletOfferReservations)
                .set({ status: 'released', releasedAt: now })
                .where(
                    and(
                        eq(outletOfferReservations.id, candidate.id),
                        eq(outletOfferReservations.status, 'held'),
                    ),
                )
                .returning({ id: outletOfferReservations.id });
            return released?.id;
        };
        const releasedId = await withCheckoutCartItemLock(
            candidate.cartItemId,
            release,
            db,
        );
        if (releasedId !== undefined) {
            releasedIds.push(releasedId);
        }
    }

    return releasedIds;
}

export async function closeExpiredOutletOffers(
    now = new Date(),
    db?: TransactionClient,
) {
    const close = async (tx: TransactionClient) => {
        const expiredOffers = await tx
            .select({ id: outletOffers.id })
            .from(outletOffers)
            .where(
                and(
                    eq(outletOffers.isDeleted, false),
                    eq(outletOffers.status, 'published'),
                    lte(outletOffers.endAt, now),
                ),
            )
            .orderBy(asc(outletOffers.id))
            .for('update');
        if (expiredOffers.length === 0) {
            return [];
        }
        const expiredOfferIds = expiredOffers.map((offer) => offer.id);
        const closed = await tx
            .update(outletOffers)
            .set({ status: 'closed' })
            .where(
                and(
                    inArray(outletOffers.id, expiredOfferIds),
                    eq(outletOffers.isDeleted, false),
                    eq(outletOffers.status, 'published'),
                    lte(outletOffers.endAt, now),
                ),
            )
            .returning({ id: outletOffers.id });

        return closed
            .map((offer) => offer.id)
            .sort((left, right) => left - right);
    };

    return db ? close(db) : storage().transaction(close);
}

export async function cleanupOutletLifecycle(now = new Date()) {
    const [releasedReservationIds, closedOfferIds] = await Promise.all([
        expireOutletReservations(now),
        closeExpiredOutletOffers(now),
    ]);

    return {
        releasedReservationIds,
        closedOfferIds,
    };
}
