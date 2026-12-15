import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import {
    advancedSowingCartAuthorizationKind,
    buildAdvancedSowingCartConfigurationV1,
} from '@gredice/js/plants';
import {
    advent2026OutletCouponExpiresAt,
    assignStripeCustomerId,
    bindStripeCheckoutAttempt,
    cleanupOutletLifecycle,
    convertOutletReservationForCartItem,
    createEntity,
    createOutletOffer,
    createStripeCheckoutAttempt,
    expireOutletReservations,
    fingerprintStripeCheckoutValue,
    getActiveStripeCheckoutAttempt,
    getOrCreateShoppingCart,
    getOutletOffer,
    getOutletOfferReservation,
    getOutletOfferReservationForCartItem,
    getOutletOfferReservationsForCartItems,
    getOutletOffers,
    getPublicOutletOffers,
    getShoppingCart,
    OutletCartTargetUnavailableError,
    OutletOfferIdentityImmutableError,
    OutletOfferUnavailableError,
    OutletReservationUnavailableError,
    openAdventCampaignDay,
    recordStripeCheckoutAttemptReconciliationMiss,
    releaseOutletReservationForCartItem,
    releaseStripeCheckoutAttempt,
    releaseStripeCheckoutAttemptAfterReconciliationMisses,
    reserveOutletOffer,
    StripeCheckoutAttemptConflictError,
    StripeCheckoutAttemptInProgressError,
    type StripeCheckoutAttemptSnapshot,
    setCartItemPaid,
    storage,
    updateEntity,
    updateOutletOffer,
    upsertEntityType,
    upsertOrRemoveCartItem,
    upsertOrRemoveCartItemWithAdvancedSowingAuthorization,
    upsertOrRemoveCartItemWithOutletReservation,
    verifyStripeCheckoutAttemptLiveCart,
} from '@gredice/storage';
import { and, eq } from 'drizzle-orm';
import { redisFailFastClient } from '../src/cache/redisCache';
import { decodeRedisCacheValue } from '../src/cache/redisCacheCodec';
import {
    events,
    outletOfferReservations,
    outletOffers,
    shoppingCarts,
} from '../src/schema';
import {
    createTestAccount,
    createTestBlock,
    createTestGarden,
    createTestRaisedBed,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

const couponOpenedAt = new Date('2026-12-01T10:00:00.000Z');

async function grantAdventOutletCoupon(accountId: string) {
    await openAdventCampaignDay({
        accountId,
        campaignId: 'calendar-2026',
        day: 1,
        clock: () => couponOpenedAt,
        resolveRewards: () => [
            {
                kind: 'outlet-seedling-coupon',
                discountPercent: 25,
                expiresAt: advent2026OutletCouponExpiresAt,
                title: 'Adventski Outlet kupon',
            },
        ],
    });
}

async function createTestPlantSort() {
    const entityTypeName = `outlet-plant-sort-${randomUUID()}`;
    await upsertEntityType({
        name: entityTypeName,
        label: 'Outlet Plant Sort',
    });

    const entityId = await createEntity(entityTypeName);
    await updateEntity({
        id: entityId,
        entityTypeName,
        state: 'published',
    });

    return entityId;
}

function addMinutes(date: Date, minutes: number) {
    return new Date(date.getTime() + minutes * 60 * 1000);
}

async function createCartItem(
    accountId: string,
    plantSortId: number,
    separateCart = false,
) {
    await assignStripeCustomerId(accountId, 'cus_outlet');
    const cart = separateCart
        ? (
              await storage()
                  .insert(shoppingCarts)
                  .values({ accountId })
                  .returning()
          )[0]
        : await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');

    const cartItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        String(plantSortId),
        'plantSort',
        1,
        undefined,
        undefined,
        undefined,
        null,
        'eur',
        true,
    );
    assert.ok(cartItemId, 'Cart item should be created');

    return {
        cart,
        cartItemId,
    };
}

async function createOutletCartTarget(accountId: string) {
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'Raised_Bed');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    return { gardenId, positionIndex: 0, raisedBedId };
}

async function createPublishedOffer({
    plantSortId,
    quantity = 1,
    now = new Date('2026-05-01T10:00:00.000Z'),
}: {
    plantSortId: number;
    quantity?: number;
    now?: Date;
}) {
    return createOutletOffer({
        plantSortId,
        sowingDate: new Date('2026-04-01T00:00:00.000Z'),
        initialPlantStatus: 'sprouted',
        imageUrls: ['https://gredice.test/outlet.png'],
        outletPriceCents: 199,
        comparePriceCents: 349,
        quantity,
        startAt: addMinutes(now, -60),
        endAt: addMinutes(now, 60),
        status: 'published',
        adminNotes: null,
    });
}

test('reserves an Advent coupon at checkout once, reuses it on release, and consumes it on conversion', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 4,
        now: couponOpenedAt,
    });
    const otherOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now: couponOpenedAt,
    });
    await grantAdventOutletCoupon(accountId);
    const [first, second, third] = [
        await createCartItem(accountId, plantSortId, true),
        await createCartItem(accountId, plantSortId, true),
        await createCartItem(accountId, plantSortId, true),
    ];
    const reserve = (
        { cart, cartItemId }: Awaited<ReturnType<typeof createCartItem>>,
        targetOfferId: number,
    ) =>
        reserveOutletOffer({
            accountId,
            cartId: cart.id,
            cartItemId,
            now: couponOpenedAt,
            offerId: targetOfferId,
        });
    const [firstHold, secondHold] = await Promise.all([
        reserve(first, offerId),
        reserve(second, otherOfferId),
    ]);
    assert.ok(firstHold && secondHold);
    assert.deepEqual(
        [
            firstHold.heldOutletPriceCents,
            secondHold.heldOutletPriceCents,
        ].sort(),
        [149, 199],
    );

    const discounted = firstHold.heldOutletPriceCents === 149 ? first : second;
    const ordinary = discounted === first ? second : first;
    const renewed = await reserve(
        discounted,
        discounted === first ? offerId : otherOfferId,
    );
    assert.equal(
        renewed?.id,
        discounted === first ? firstHold.id : secondHold.id,
    );
    assert.equal(renewed?.heldOutletPriceCents, 149);

    assert.ok(renewed);
    const paymentAttempt = outletAttemptSnapshot({
        cartId: discounted.cart.id,
        cartItemId: discounted.cartItemId,
        entityId: String(plantSortId),
        reservation: renewed,
    });
    assert.equal(paymentAttempt.items[0]?.paymentAmount, 149);
    await createStripeCheckoutAttempt(paymentAttempt, {
        accountId,
        now: couponOpenedAt,
    });
    await releaseStripeCheckoutAttempt({
        attemptId: paymentAttempt.attemptId,
        cartId: discounted.cart.id,
        reason: 'cancelled',
        sessionId: null,
    });
    assert.equal(
        (await getOutletOfferReservation(renewed.id))?.status,
        'released',
    );
    const thirdHold = await reserve(third, offerId);
    assert.equal(thirdHold?.heldOutletPriceCents, 149);
    await convertOutletReservationForCartItem(third.cartItemId, couponOpenedAt);
    assert.equal(
        (await getOutletOfferReservation(thirdHold.id))?.status,
        'converted',
    );

    await releaseOutletReservationForCartItem(
        ordinary.cartItemId,
        couponOpenedAt,
    );
    const afterConversion = await reserve(
        ordinary,
        ordinary === first ? offerId : otherOfferId,
    );
    assert.equal(afterConversion?.heldOutletPriceCents, 199);
    assert.equal((await getOutletOffer(offerId))?.outletPriceCents, 199);
});

test('caps the held Outlet coupon price at expiry and captures the ordinary price afterwards', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const plantSortId = await createTestPlantSort();
    const cutoff = new Date(advent2026OutletCouponExpiresAt);
    const beforeCutoff = addMinutes(cutoff, -5);
    const offerId = await createPublishedOffer({
        plantSortId,
        now: beforeCutoff,
    });
    await grantAdventOutletCoupon(accountId);
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reserveAt = (now: Date) =>
        reserveOutletOffer({
            accountId,
            cartId: cart.id,
            cartItemId,
            now,
            offerId,
        });

    const before = await reserveAt(beforeCutoff);
    assert.ok(before);
    assert.equal(before.heldOutletPriceCents, 149);
    assert.equal(
        before.holdExpiresAt.toISOString(),
        advent2026OutletCouponExpiresAt,
    );

    const checkout = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        now: beforeCutoff,
        holdMinutes: 35,
        checkoutHold: true,
        offerId,
    });
    assert.equal(checkout?.id, before.id);
    assert.equal(checkout?.heldOutletPriceCents, 149);
    assert.equal(
        checkout?.holdExpiresAt.toISOString(),
        addMinutes(beforeCutoff, 35).toISOString(),
    );

    const after = await reserveAt(cutoff);
    assert.ok(after);
    assert.notEqual(after.id, before.id);
    assert.equal(after.heldOutletPriceCents, 199);
    assert.equal(
        (await getOutletOfferReservation(before.id))?.status,
        'released',
    );
});

function outletAttemptSnapshot({
    cartId,
    cartItemId,
    entityId,
    reservation,
    target,
}: {
    cartId: number;
    cartItemId: number;
    entityId: string;
    reservation: NonNullable<
        Awaited<ReturnType<typeof getOutletOfferReservation>>
    >;
    target?: {
        gardenId: number;
        positionIndex: number;
        raisedBedId: number;
    };
}): StripeCheckoutAttemptSnapshot {
    const attemptId = randomUUID();
    return {
        attemptId,
        cartId,
        expectedNonStripeCartItemIds: [],
        harvestDates: [],
        items: [
            {
                additionalDataFingerprint: fingerprintStripeCheckoutValue(null),
                amount: 1,
                cartId,
                checkoutAdditionalDataFingerprint:
                    fingerprintStripeCheckoutValue({}),
                currency: 'eur',
                entityId,
                entityTypeName: 'plantSort',
                gardenId: target?.gardenId ?? null,
                id: cartItemId,
                outlet: {
                    comparePriceCents: reservation.heldComparePriceCents,
                    initialPlantStatus: reservation.heldInitialPlantStatus,
                    offerId: reservation.outletOfferId,
                    priceCents: reservation.heldOutletPriceCents,
                    reservationId: reservation.id,
                    sowingDate: reservation.heldSowingDate.toISOString(),
                },
                paymentAmount: reservation.heldOutletPriceCents,
                paymentKind: 'stripe',
                positionIndex: target?.positionIndex ?? null,
                raisedBedId: target?.raisedBedId ?? null,
                status: 'new',
            },
        ],
        stripeSession: {
            allowPromotionCodes: true,
            customerFingerprint: fingerprintStripeCheckoutValue('cus_outlet'),
            expiresAt: reservation.holdExpiresAt.toISOString(),
            items: [
                {
                    cartItemId,
                    price: {
                        currency: 'eur',
                        valueInCents: reservation.heldOutletPriceCents,
                    },
                    product: { name: 'Outlet item' },
                    quantity: 1,
                },
            ],
            returnUrls: {
                cancel: 'https://example.test/cancel',
                success: 'https://example.test/success',
            },
        },
        userFingerprint: fingerprintStripeCheckoutValue('user-outlet'),
        version: 1,
    };
}

test('getOutletOffers returns active published offers with remaining stock', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const activeOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    await createOutletOffer({
        plantSortId,
        sowingDate: new Date('2026-04-01T00:00:00.000Z'),
        initialPlantStatus: 'sprouted',
        imageUrls: [],
        outletPriceCents: 199,
        comparePriceCents: null,
        quantity: 1,
        startAt: addMinutes(now, -60),
        endAt: addMinutes(now, 60),
        status: 'draft',
        adminNotes: null,
    });
    await createOutletOffer({
        plantSortId,
        sowingDate: new Date('2026-04-01T00:00:00.000Z'),
        initialPlantStatus: 'sprouted',
        imageUrls: [],
        outletPriceCents: 199,
        comparePriceCents: null,
        quantity: 1,
        startAt: addMinutes(now, -120),
        endAt: addMinutes(now, -60),
        status: 'published',
        adminNotes: null,
    });

    const offers = await getOutletOffers({ now });

    assert.deepEqual(
        offers.map((offer) => offer.id),
        [activeOfferId],
    );
    assert.equal(offers[0]?.remainingQuantity, 2);
    assert.equal(offers[0]?.reservedQuantity, 0);
    assert.equal(offers[0]?.soldQuantity, 0);
});

test('reserveOutletOffer creates a held reservation and blocks overselling', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);

    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    assert.equal(reservation.outletOfferId, offerId);
    assert.equal(reservation.cartItemId, cartItemId);
    assert.equal(reservation.status, 'held');
    assert.equal(
        reservation.holdExpiresAt.toISOString(),
        addMinutes(now, 15).toISOString(),
    );

    const offer = await getOutletOffer(offerId, now);
    assert.equal(offer?.remainingQuantity, 0);
    assert.equal(offer?.reservedQuantity, 1);
    const availableOffers = await getOutletOffers({ now });
    assert.equal(
        availableOffers.some((availableOffer) => availableOffer.id === offerId),
        false,
    );
    const sceneOffers = await getOutletOffers({ includeSoldOut: true, now });
    const soldOutSceneOffer = sceneOffers.find(
        (sceneOffer) => sceneOffer.id === offerId,
    );
    assert.equal(soldOutSceneOffer?.remainingQuantity, 0);

    const otherAccountId = await createTestAccount();
    const otherCartItem = await createCartItem(otherAccountId, plantSortId);
    await assert.rejects(
        () =>
            reserveOutletOffer({
                offerId,
                accountId: otherAccountId,
                cartId: otherCartItem.cart.id,
                cartItemId: otherCartItem.cartItemId,
                now,
            }),
        OutletOfferUnavailableError,
    );
});

test('opposite outlet switches lock offers and reservations canonically', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const switchedAt = addMinutes(now, 1);
    const plantSortId = await createTestPlantSort();
    const firstOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const secondOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const firstAccountId = await createTestAccount();
    const secondAccountId = await createTestAccount();
    const firstCartItem = await createCartItem(firstAccountId, plantSortId);
    const secondCartItem = await createCartItem(secondAccountId, plantSortId);
    const [firstReservation, secondReservation] = await Promise.all([
        reserveOutletOffer({
            accountId: firstAccountId,
            cartId: firstCartItem.cart.id,
            cartItemId: firstCartItem.cartItemId,
            now,
            offerId: firstOfferId,
        }),
        reserveOutletOffer({
            accountId: secondAccountId,
            cartId: secondCartItem.cart.id,
            cartItemId: secondCartItem.cartItemId,
            now,
            offerId: secondOfferId,
        }),
    ]);

    const [firstSwitch, secondSwitch] = await Promise.all([
        reserveOutletOffer({
            accountId: firstAccountId,
            cartId: firstCartItem.cart.id,
            cartItemId: firstCartItem.cartItemId,
            now: switchedAt,
            offerId: secondOfferId,
        }),
        reserveOutletOffer({
            accountId: secondAccountId,
            cartId: secondCartItem.cart.id,
            cartItemId: secondCartItem.cartItemId,
            now: switchedAt,
            offerId: firstOfferId,
        }),
    ]);

    assert.equal(firstSwitch.outletOfferId, secondOfferId);
    assert.equal(secondSwitch.outletOfferId, firstOfferId);
    assert.equal(
        (await getOutletOfferReservation(firstReservation.id))?.status,
        'released',
    );
    assert.equal(
        (await getOutletOfferReservation(secondReservation.id))?.status,
        'released',
    );
    const [firstOffer, secondOffer] = await Promise.all([
        getOutletOffer(firstOfferId, switchedAt),
        getOutletOffer(secondOfferId, switchedAt),
    ]);
    assert.equal(firstOffer?.reservedQuantity, 1);
    assert.equal(firstOffer?.remainingQuantity, 1);
    assert.equal(secondOffer?.reservedQuantity, 1);
    assert.equal(secondOffer?.remainingQuantity, 1);
});

test('checkout rechecks outlet hold expiry after waiting for the offer lock', {
    skip: process.env.GREDICE_TEST_DB_PROVIDER === 'pglite',
}, async (t) => {
    createTestDb();
    const heldAt = new Date('2026-05-01T10:00:00.000Z');
    const checkoutStartedAt = addMinutes(heldAt, 14);
    const reallocatedAt = new Date(addMinutes(heldAt, 15).getTime() + 1);
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now: heldAt });
    const firstAccountId = await createTestAccount();
    const firstCartItem = await createCartItem(firstAccountId, plantSortId);
    const firstReservation = await reserveOutletOffer({
        accountId: firstAccountId,
        cartId: firstCartItem.cart.id,
        cartItemId: firstCartItem.cartItemId,
        now: heldAt,
        offerId,
    });
    const firstAttempt = outletAttemptSnapshot({
        cartId: firstCartItem.cart.id,
        cartItemId: firstCartItem.cartItemId,
        entityId: plantSortId.toString(),
        reservation: firstReservation,
    });
    const secondAccountId = await createTestAccount();
    const secondCartItem = await createCartItem(secondAccountId, plantSortId);

    let signalOfferLocked: (() => void) | undefined;
    const offerLocked = new Promise<void>((resolve) => {
        signalOfferLocked = resolve;
    });
    let releaseOfferLock: (() => void) | undefined;
    const holdOfferLock = new Promise<void>((resolve) => {
        releaseOfferLock = resolve;
    });
    const reallocation = storage().transaction(async (tx) => {
        await tx
            .select({ id: outletOffers.id })
            .from(outletOffers)
            .where(eq(outletOffers.id, offerId))
            .for('update');
        signalOfferLocked?.();
        await holdOfferLock;
        return reserveOutletOffer({
            accountId: secondAccountId,
            cartId: secondCartItem.cart.id,
            cartItemId: secondCartItem.cartItemId,
            db: tx,
            now: reallocatedAt,
            offerId,
        });
    });
    await offerLocked;

    t.mock.timers.enable({ apis: ['Date'], now: checkoutStartedAt });
    const rejectedAttempt = assert.rejects(
        createStripeCheckoutAttempt(firstAttempt, {
            accountId: firstAccountId,
        }),
        (error) => {
            assert.ok(error instanceof StripeCheckoutAttemptConflictError);
            assert.equal(error.category, 'outlet_reservation_inactive');
            return true;
        },
    );
    t.mock.timers.setTime(reallocatedAt.getTime());
    releaseOfferLock?.();

    const secondReservation = await reallocation;
    await rejectedAttempt;
    assert.equal(secondReservation.cartItemId, secondCartItem.cartItemId);
    assert.equal(
        await getActiveStripeCheckoutAttempt(firstCartItem.cart.id),
        undefined,
    );
    const offer = await getOutletOffer(offerId, reallocatedAt);
    assert.equal(offer?.reservedQuantity, 1);
    assert.equal(offer?.remainingQuantity, 0);
});

test('stale attempt release cannot release a later attempt reservation', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const firstReservation = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        offerId,
        now,
    });
    const firstAttempt = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: plantSortId.toString(),
        reservation: firstReservation,
    });
    await createStripeCheckoutAttempt(firstAttempt, { accountId, now });
    await releaseStripeCheckoutAttempt({
        attemptId: firstAttempt.attemptId,
        cartId: cart.id,
        reason: 'cancelled',
        sessionId: null,
    });
    assert.equal(
        (await getOutletOfferReservation(firstReservation.id))?.status,
        'released',
    );

    const secondReservation = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        offerId,
        now: addMinutes(now, 1),
    });
    assert.notEqual(secondReservation.id, firstReservation.id);
    const secondAttempt = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: plantSortId.toString(),
        reservation: secondReservation,
    });
    await createStripeCheckoutAttempt(secondAttempt, {
        accountId,
        now: addMinutes(now, 1),
    });

    await releaseStripeCheckoutAttempt({
        attemptId: firstAttempt.attemptId,
        cartId: cart.id,
        reason: 'expired',
        sessionId: null,
    });
    assert.equal(
        (await getOutletOfferReservation(secondReservation.id))?.status,
        'held',
    );
});

test('orphan reconciliation releases only the reservation captured by the attempt snapshot', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 3,
        now,
    });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const attemptReservation = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        offerId,
        now,
    });
    const attempt = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: plantSortId.toString(),
        reservation: attemptReservation,
    });
    await createStripeCheckoutAttempt(attempt, { accountId, now });

    const [unrelatedReservation] = await storage()
        .insert(outletOfferReservations)
        .values({
            accountId,
            cartId: cart.id,
            cartItemId,
            heldComparePriceCents: attemptReservation.heldComparePriceCents,
            heldInitialPlantStatus: attemptReservation.heldInitialPlantStatus,
            heldOutletPriceCents: attemptReservation.heldOutletPriceCents,
            heldSowingDate: attemptReservation.heldSowingDate,
            holdExpiresAt: addMinutes(now, 120),
            outletOfferId: offerId,
            quantity: 1,
            status: 'held',
        })
        .returning();
    assert.ok(unrelatedReservation);

    const firstObservedAt = addMinutes(attemptReservation.holdExpiresAt, 1);
    await recordStripeCheckoutAttemptReconciliationMiss({
        attemptId: attempt.attemptId,
        cartId: cart.id,
        observedAt: firstObservedAt,
    });
    await storage()
        .update(events)
        .set({ createdAt: firstObservedAt })
        .where(
            and(
                eq(events.aggregateId, `shoppingCart:${cart.id.toString()}`),
                eq(events.type, 'checkout.stripeAttempt.reconciliationMiss'),
            ),
        );
    const secondObservedAt = addMinutes(firstObservedAt, 61);
    await recordStripeCheckoutAttemptReconciliationMiss({
        attemptId: attempt.attemptId,
        cartId: cart.id,
        observedAt: secondObservedAt,
    });
    const result = await releaseStripeCheckoutAttemptAfterReconciliationMisses({
        attemptId: attempt.attemptId,
        cartId: cart.id,
        missBefore: addMinutes(secondObservedAt, -60),
        now: secondObservedAt,
    });

    assert.equal(result.status, 'released');
    assert.equal(
        (await getOutletOfferReservation(attemptReservation.id))?.status,
        'released',
    );
    assert.equal(
        (await getOutletOfferReservation(unrelatedReservation.id))?.status,
        'held',
    );
});

test('checkout rejects an outlet switch and active attempt fences later reservations', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const firstOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const secondOfferId = await createPublishedOffer({
        plantSortId,
        quantity: 1,
        now,
    });
    const otherPlantSortId = await createTestPlantSort();
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const firstReservation = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        holdMinutes: 31,
        now,
        offerId: firstOfferId,
    });
    await assert.rejects(
        () =>
            updateOutletOffer(firstOfferId, {
                plantSortId: otherPlantSortId,
            }),
        OutletOfferIdentityImmutableError,
    );
    const staleAttempt = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: plantSortId.toString(),
        reservation: firstReservation,
    });
    const switchedAt = addMinutes(now, 1);
    const secondReservation = await reserveOutletOffer({
        accountId,
        cartId: cart.id,
        cartItemId,
        holdMinutes: 31,
        now: switchedAt,
        offerId: secondOfferId,
    });

    await assert.rejects(
        () =>
            createStripeCheckoutAttempt(staleAttempt, {
                accountId,
                now: switchedAt,
            }),
        (error) => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /outlet_reservation/u);
            return true;
        },
    );

    const currentAttempt = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: plantSortId.toString(),
        reservation: secondReservation,
    });
    await createStripeCheckoutAttempt(currentAttempt, {
        accountId,
        now: switchedAt,
    });
    await assert.rejects(
        () =>
            reserveOutletOffer({
                accountId,
                cartId: cart.id,
                cartItemId,
                holdMinutes: 31,
                now: addMinutes(switchedAt, 1),
                offerId: firstOfferId,
            }),
        /active Stripe checkout attempt/u,
    );
    await assert.rejects(
        () => releaseOutletReservationForCartItem(cartItemId),
        /active Stripe checkout attempt/u,
    );
    const delayedWebhookAt = new Date(
        secondReservation.holdExpiresAt.getTime() + 1,
    );
    const protectedOffer = await getOutletOffer(
        secondOfferId,
        delayedWebhookAt,
    );
    assert.equal(protectedOffer?.reservedQuantity, 1);
    assert.equal(protectedOffer?.remainingQuantity, 0);
    const otherAccountId = await createTestAccount();
    const otherCartItem = await createCartItem(otherAccountId, plantSortId);
    await assert.rejects(
        () =>
            reserveOutletOffer({
                accountId: otherAccountId,
                cartId: otherCartItem.cart.id,
                cartItemId: otherCartItem.cartItemId,
                now: delayedWebhookAt,
                offerId: secondOfferId,
            }),
        OutletOfferUnavailableError,
    );
    const releasedAtExpiry = await expireOutletReservations(delayedWebhookAt);
    assert.equal(releasedAtExpiry.includes(secondReservation.id), false);
    assert.equal(
        (await getOutletOfferReservation(secondReservation.id))?.status,
        'held',
    );
    await bindStripeCheckoutAttempt({
        attemptId: currentAttempt.attemptId,
        cartId: cart.id,
        sessionId: 'cs_delayed_outlet',
    });
    assert.equal(
        (
            await convertOutletReservationForCartItem(
                cartItemId,
                delayedWebhookAt,
            )
        ).status,
        'converted',
    );
    const fulfillmentCommittedAttempt = await getActiveStripeCheckoutAttempt(
        cart.id,
    );
    assert.ok(fulfillmentCommittedAttempt);
    await verifyStripeCheckoutAttemptLiveCart(fulfillmentCommittedAttempt);
    await setCartItemPaid(cartItemId);
    const resumableAttempt = await getActiveStripeCheckoutAttempt(cart.id);
    assert.ok(resumableAttempt);
    await verifyStripeCheckoutAttemptLiveCart(resumableAttempt);
});

test('outlet cart upsert rolls back when reservation fails', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);

    await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    const otherAccountId = await createTestAccount();
    const otherCart = await getOrCreateShoppingCart(otherAccountId);
    assert.ok(otherCart, 'Cart should be created');
    const target = await createOutletCartTarget(otherAccountId);

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                cartId: otherCart.id,
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                amount: 1,
                currency: 'eur',
                forceCreate: true,
                ...target,
                outletOfferId: offerId,
                accountId: otherAccountId,
                now,
            }),
        OutletOfferUnavailableError,
    );

    const rolledBackCart = await getShoppingCart(otherCart.id);
    assert.deepEqual(rolledBackCart?.items ?? [], []);
});

test('concurrent exact outlet cart retries create one item and one hold', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const input = {
        accountId,
        additionalData: JSON.stringify({ outletOfferId: offerId }),
        amount: 1,
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        ...target,
        now,
        outletOfferId: offerId,
    };

    const [firstItemId, secondItemId] = await Promise.all([
        upsertOrRemoveCartItemWithOutletReservation(input),
        upsertOrRemoveCartItemWithOutletReservation(input),
    ]);

    assert.ok(firstItemId);
    assert.equal(secondItemId, firstItemId);
    assert.equal(
        await upsertOrRemoveCartItemWithOutletReservation(input),
        firstItemId,
    );
    const persistedCart = await getShoppingCart(cart.id);
    assert.deepEqual(
        persistedCart?.items.map((item) => item.id),
        [firstItemId],
    );
    const reservations = await getOutletOfferReservationsForCartItems([
        firstItemId,
    ]);
    assert.equal(reservations.length, 1);
    assert.equal(reservations[0]?.status, 'held');
    const offer = await getOutletOffer(offerId, now);
    assert.equal(offer?.reservedQuantity, 1);
    assert.equal(offer?.remainingQuantity, 0);
});

test('id-less outlet cart retries retain the active checkout fence', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    await assignStripeCustomerId(accountId, 'cus_outlet');
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const input = {
        accountId,
        amount: 1,
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        ...target,
        now,
        outletOfferId: offerId,
    };
    const cartItemId = await upsertOrRemoveCartItemWithOutletReservation(input);
    assert.ok(cartItemId);
    const reservation = await getOutletOfferReservationForCartItem(cartItemId);
    assert.ok(reservation);
    await createStripeCheckoutAttempt(
        outletAttemptSnapshot({
            cartId: cart.id,
            cartItemId,
            entityId: plantSortId.toString(),
            reservation,
            target,
        }),
        { accountId, now },
    );

    await assert.rejects(
        () => upsertOrRemoveCartItemWithOutletReservation(input),
        StripeCheckoutAttemptInProgressError,
    );
    assert.deepEqual(
        (await getShoppingCart(cart.id))?.items.map((item) => item.id),
        [cartItemId],
    );
});

test('id-less outlet cart addition rejects a different live plant target', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const existingItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        target.positionIndex,
        null,
        'eur',
        true,
    );
    assert.ok(existingItemId);

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 1,
                cartId: cart.id,
                currency: 'eur',
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                ...target,
                now,
                outletOfferId: offerId,
            }),
        OutletCartTargetUnavailableError,
    );

    const persistedCart = await getShoppingCart(cart.id);
    assert.deepEqual(
        persistedCart?.items.map((item) => item.id),
        [existingItemId],
    );
    assert.equal((await getOutletOffer(offerId, now))?.remainingQuantity, 1);
});

test('outlet cart mutation rejects a non-unit amount without reserving stock', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 2,
                cartId: cart.id,
                currency: 'eur',
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                ...target,
                now,
                outletOfferId: offerId,
            }),
        OutletReservationUnavailableError,
    );
    assert.deepEqual((await getShoppingCart(cart.id))?.items, []);
    assert.equal((await getOutletOffer(offerId, now))?.remainingQuantity, 2);
});

test('explicit outlet conversion rejects a different persisted garden and bed', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const persistedTarget = await createOutletCartTarget(accountId);
    const suppliedTarget = await createOutletCartTarget(accountId);
    const cartItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        persistedTarget.gardenId,
        persistedTarget.raisedBedId,
        persistedTarget.positionIndex,
        null,
        'inventory',
        true,
    );
    assert.ok(cartItemId);

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 1,
                cartId: cart.id,
                currency: 'eur',
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                id: cartItemId,
                ...suppliedTarget,
                now,
                outletOfferId: offerId,
            }),
        OutletCartTargetUnavailableError,
    );
    const persistedItem = (await getShoppingCart(cart.id))?.items.find(
        (item) => item.id === cartItemId,
    );
    assert.equal(persistedItem?.gardenId, persistedTarget.gardenId);
    assert.equal(persistedItem?.raisedBedId, persistedTarget.raisedBedId);
    assert.equal(persistedItem?.currency, 'inventory');
    assert.equal(
        await getOutletOfferReservationForCartItem(cartItemId),
        undefined,
    );
});

test('explicit outlet conversion rejects another live row at its persisted target', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const firstItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        target.positionIndex,
        'first',
        'inventory',
        true,
    );
    const secondItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        target.positionIndex,
        'second',
        'eur',
        true,
    );
    assert.ok(firstItemId);
    assert.ok(secondItemId);

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 1,
                cartId: cart.id,
                currency: 'eur',
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                id: firstItemId,
                ...target,
                now,
                outletOfferId: offerId,
            }),
        OutletCartTargetUnavailableError,
    );
    assert.equal(
        await getOutletOfferReservationForCartItem(firstItemId),
        undefined,
    );
});

test('held outlet item atomically swaps with one ordinary direct target row', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const input = {
        accountId,
        amount: 1,
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        ...target,
        now,
        outletOfferId: offerId,
    };
    const outletItemId =
        await upsertOrRemoveCartItemWithOutletReservation(input);
    assert.ok(outletItemId);
    const occupiedItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        1,
        null,
        'eur',
        true,
    );
    assert.ok(occupiedItemId);

    assert.equal(
        await upsertOrRemoveCartItemWithOutletReservation({
            ...input,
            id: outletItemId,
            positionIndex: 1,
        }),
        outletItemId,
    );
    const swappedCart = await getShoppingCart(cart.id);
    assert.equal(
        swappedCart?.items.find((item) => item.id === outletItemId)
            ?.positionIndex,
        1,
    );
    assert.equal(
        swappedCart?.items.find((item) => item.id === occupiedItemId)
            ?.positionIndex,
        0,
    );

    await upsertOrRemoveCartItem(
        occupiedItemId,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        0,
        null,
        'eur',
    );
    const idempotentSecondSwapRequest = await getShoppingCart(cart.id);
    assert.equal(
        idempotentSecondSwapRequest?.items.find(
            (item) => item.id === occupiedItemId,
        )?.positionIndex,
        0,
    );

    assert.equal(
        await upsertOrRemoveCartItemWithOutletReservation({
            ...input,
            id: outletItemId,
            positionIndex: 2,
        }),
        outletItemId,
    );
    assert.equal(
        (await getShoppingCart(cart.id))?.items.find(
            (item) => item.id === outletItemId,
        )?.positionIndex,
        2,
    );
});

test('two held outlet items atomically swap and keep their reservations', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const baseInput = {
        accountId,
        amount: 1,
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        gardenId: target.gardenId,
        now,
        outletOfferId: offerId,
        raisedBedId: target.raisedBedId,
    };
    const firstItemId = await upsertOrRemoveCartItemWithOutletReservation({
        ...baseInput,
        positionIndex: 0,
    });
    const secondItemId = await upsertOrRemoveCartItemWithOutletReservation({
        ...baseInput,
        positionIndex: 1,
    });
    assert.ok(firstItemId);
    assert.ok(secondItemId);

    await upsertOrRemoveCartItemWithOutletReservation({
        ...baseInput,
        id: firstItemId,
        positionIndex: 1,
    });
    await upsertOrRemoveCartItemWithOutletReservation({
        ...baseInput,
        id: secondItemId,
        positionIndex: 0,
    });

    const swappedCart = await getShoppingCart(cart.id);
    assert.equal(
        swappedCart?.items.find((item) => item.id === firstItemId)
            ?.positionIndex,
        1,
    );
    assert.equal(
        swappedCart?.items.find((item) => item.id === secondItemId)
            ?.positionIndex,
        0,
    );
    assert.equal(
        (await getOutletOfferReservationForCartItem(firstItemId))
            ?.outletOfferId,
        offerId,
    );
    assert.equal(
        (await getOutletOfferReservationForCartItem(secondItemId))
            ?.outletOfferId,
        offerId,
    );
    assert.equal((await getOutletOffer(offerId, now))?.reservedQuantity, 2);
});

test('outlet target rejects another pending Advanced Sowing footprint', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const plan = buildAdvancedSowingCartConfigurationV1({
        anchorPositionIndex: 11,
        bedFieldCount: 18,
        maxDistanceCm: 60,
        minDistanceCm: 15,
        optimalDistanceCm: 30,
        selectedDistanceCm: 60,
    });
    const overlappingPosition = plan.occupiedPositionIndices.find(
        (positionIndex) => positionIndex !== plan.anchorPositionIndex,
    );
    assert.notEqual(overlappingPosition, undefined);
    await upsertOrRemoveCartItemWithAdvancedSowingAuthorization({
        amount: 1,
        authorization: {
            kind: advancedSowingCartAuthorizationKind,
            plan,
            version: 1,
        },
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        gardenId: target.gardenId,
        positionIndex: plan.anchorPositionIndex,
        raisedBedId: target.raisedBedId,
    });

    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 1,
                cartId: cart.id,
                currency: 'eur',
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                gardenId: target.gardenId,
                now,
                outletOfferId: offerId,
                positionIndex: overlappingPosition,
                raisedBedId: target.raisedBedId,
            }),
        OutletCartTargetUnavailableError,
    );
    assert.equal((await getOutletOffer(offerId, now))?.remainingQuantity, 1);
});

test('concurrent Outlet and generic direct additions leave one target row', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);

    const results = await Promise.allSettled([
        upsertOrRemoveCartItemWithOutletReservation({
            accountId,
            amount: 1,
            cartId: cart.id,
            currency: 'eur',
            entityId: plantSortId.toString(),
            entityTypeName: 'plantSort',
            ...target,
            now,
            outletOfferId: offerId,
        }),
        upsertOrRemoveCartItem(
            null,
            cart.id,
            plantSortId.toString(),
            'plantSort',
            1,
            target.gardenId,
            target.raisedBedId,
            target.positionIndex,
            'ordinary-direct',
            'eur',
            true,
        ),
    ]);

    assert.equal(
        results.filter((result) => result.status === 'fulfilled').length,
        1,
    );
    assert.equal(
        results.filter((result) => result.status === 'rejected').length,
        1,
    );
    const persistedCart = await getShoppingCart(cart.id);
    assert.equal(persistedCart?.items.length, 1);
});

test('concurrent Outlet and Advanced Sowing additions cannot overlap a footprint', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const plan = buildAdvancedSowingCartConfigurationV1({
        anchorPositionIndex: 11,
        bedFieldCount: 18,
        maxDistanceCm: 60,
        minDistanceCm: 15,
        optimalDistanceCm: 30,
        selectedDistanceCm: 60,
    });
    const overlappingPosition = plan.occupiedPositionIndices.find(
        (positionIndex) => positionIndex !== plan.anchorPositionIndex,
    );
    assert.notEqual(overlappingPosition, undefined);

    const results = await Promise.allSettled([
        upsertOrRemoveCartItemWithOutletReservation({
            accountId,
            amount: 1,
            cartId: cart.id,
            currency: 'eur',
            entityId: plantSortId.toString(),
            entityTypeName: 'plantSort',
            gardenId: target.gardenId,
            now,
            outletOfferId: offerId,
            positionIndex: overlappingPosition,
            raisedBedId: target.raisedBedId,
        }),
        upsertOrRemoveCartItemWithAdvancedSowingAuthorization({
            amount: 1,
            authorization: {
                kind: advancedSowingCartAuthorizationKind,
                plan,
                version: 1,
            },
            cartId: cart.id,
            currency: 'eur',
            entityId: plantSortId.toString(),
            entityTypeName: 'plantSort',
            forceCreate: true,
            gardenId: target.gardenId,
            positionIndex: plan.anchorPositionIndex,
            raisedBedId: target.raisedBedId,
        }),
    ]);

    assert.equal(
        results.filter((result) => result.status === 'fulfilled').length,
        1,
    );
    assert.equal(
        results.filter((result) => result.status === 'rejected').length,
        1,
    );
    assert.equal((await getShoppingCart(cart.id))?.items.length, 1);
});

test('outlet cart mutation normalizes a supplied currency and fails closed otherwise', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const accountId = await createTestAccount();
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart, 'Cart should be created');
    const target = await createOutletCartTarget(accountId);
    const inventoryItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        target.gardenId,
        target.raisedBedId,
        target.positionIndex,
        null,
        'inventory',
        true,
    );
    assert.ok(inventoryItemId);

    await upsertOrRemoveCartItemWithOutletReservation({
        accountId,
        amount: 1,
        cartId: cart.id,
        currency: 'eur',
        entityId: plantSortId.toString(),
        entityTypeName: 'plantSort',
        id: inventoryItemId,
        ...target,
        now,
        outletOfferId: offerId,
    });
    assert.equal(
        (await getShoppingCart(cart.id))?.items.find(
            (item) => item.id === inventoryItemId,
        )?.currency,
        'eur',
    );

    const unsupportedTarget = { ...target, positionIndex: 1 };
    const unsupportedItemId = await upsertOrRemoveCartItem(
        null,
        cart.id,
        plantSortId.toString(),
        'plantSort',
        1,
        unsupportedTarget.gardenId,
        unsupportedTarget.raisedBedId,
        unsupportedTarget.positionIndex,
        null,
        'inventory',
        true,
    );
    assert.ok(unsupportedItemId);
    await assert.rejects(
        () =>
            upsertOrRemoveCartItemWithOutletReservation({
                accountId,
                amount: 1,
                cartId: cart.id,
                entityId: plantSortId.toString(),
                entityTypeName: 'plantSort',
                id: unsupportedItemId,
                ...unsupportedTarget,
                now,
                outletOfferId: offerId,
            }),
        OutletReservationUnavailableError,
    );
    assert.equal(
        (await getShoppingCart(cart.id))?.items.find(
            (item) => item.id === unsupportedItemId,
        )?.currency,
        'inventory',
    );
    assert.equal(
        await getOutletOfferReservationForCartItem(unsupportedItemId),
        undefined,
    );
});

test('reserveOutletOffer refreshes an existing reservation without double-counting stock', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const refreshedAt = addMinutes(now, 5);
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);

    const firstReservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });
    const refreshedReservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now: refreshedAt,
    });

    assert.equal(refreshedReservation.id, firstReservation.id);
    assert.equal(
        refreshedReservation.holdExpiresAt.toISOString(),
        addMinutes(refreshedAt, 15).toISOString(),
    );

    const offer = await getOutletOffer(offerId, refreshedAt);
    assert.equal(offer?.remainingQuantity, 0);
    assert.equal(offer?.reservedQuantity, 1);
});

test('expired outlet holds are ignored and can be released in bulk', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const later = addMinutes(now, 16);
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    const offer = await getOutletOffer(offerId, later);
    assert.equal(offer?.remainingQuantity, 1);
    assert.equal(offer?.reservedQuantity, 0);

    const releasedIds = await expireOutletReservations(later);
    assert.ok(releasedIds.includes(reservation.id));

    const releasedReservation = await getOutletOfferReservation(reservation.id);
    assert.equal(releasedReservation?.status, 'released');
    assert.equal(
        releasedReservation?.releasedAt?.toISOString(),
        later.toISOString(),
    );
});

test('cleanupOutletLifecycle releases expired holds and closes expired offers', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const later = addMinutes(now, 61);
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const secondOfferId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    const cleanup = await cleanupOutletLifecycle(later);

    assert.ok(cleanup.releasedReservationIds.includes(reservation.id));
    assert.ok(cleanup.closedOfferIds.includes(offerId));
    assert.ok(cleanup.closedOfferIds.includes(secondOfferId));
    assert.deepEqual(
        cleanup.closedOfferIds,
        [...cleanup.closedOfferIds].sort((left, right) => left - right),
    );

    const releasedReservation = await getOutletOfferReservation(reservation.id);
    const closedOffer = await getOutletOffer(offerId, later);
    const secondClosedOffer = await getOutletOffer(secondOfferId, later);
    assert.equal(releasedReservation?.status, 'released');
    assert.equal(closedOffer?.status, 'closed');
    assert.equal(secondClosedOffer?.status, 'closed');
});

test('removing a cart item releases its outlet reservation', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    await upsertOrRemoveCartItem(
        cartItemId,
        cart.id,
        String(plantSortId),
        'plantSort',
        0,
    );

    const releasedReservation = await getOutletOfferReservation(reservation.id);
    assert.equal(releasedReservation?.status, 'released');

    const offer = await getOutletOffer(offerId, now);
    assert.equal(offer?.remainingQuantity, 1);
});

test('converting an outlet reservation is idempotent and keeps held snapshots', async () => {
    createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    await updateOutletOffer(offerId, {
        outletPriceCents: 249,
        comparePriceCents: 399,
        sowingDate: new Date('2026-04-15T00:00:00.000Z'),
    });
    await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now: addMinutes(now, 1),
        holdMinutes: 30,
    });

    const convertedReservation = await convertOutletReservationForCartItem(
        cartItemId,
        addMinutes(now, 2),
    );
    const secondConversion = await convertOutletReservationForCartItem(
        cartItemId,
        addMinutes(now, 3),
    );

    assert.equal(convertedReservation.id, reservation.id);
    assert.equal(convertedReservation.status, 'converted');
    assert.equal(secondConversion.id, reservation.id);
    assert.equal(secondConversion.status, 'converted');
    assert.equal(convertedReservation.heldOutletPriceCents, 199);
    assert.equal(convertedReservation.heldComparePriceCents, 349);
    assert.equal(
        convertedReservation.heldSowingDate.toISOString(),
        '2026-04-01T00:00:00.000Z',
    );

    const offer = await getOutletOffer(offerId, addMinutes(now, 2));
    assert.equal(offer?.remainingQuantity, 0);
    assert.equal(offer?.soldQuantity, 1);
});

test('outlet conversion rolls back with a failed planting transaction and remains retryable', async () => {
    const db = createTestDb();
    const now = new Date('2026-05-01T10:00:00.000Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reservation = await reserveOutletOffer({
        offerId,
        accountId,
        cartId: cart.id,
        cartItemId,
        now,
    });

    await assert.rejects(
        db.transaction(async (transaction) => {
            await convertOutletReservationForCartItem(
                cartItemId,
                addMinutes(now, 1),
                transaction,
            );
            throw new Error('simulated plant event insert failure');
        }),
        /simulated plant event insert failure/,
    );

    const rolledBackReservation = await getOutletOfferReservation(
        reservation.id,
    );
    assert.equal(rolledBackReservation?.status, 'held');

    const retriedReservation = await db.transaction((transaction) =>
        convertOutletReservationForCartItem(
            cartItemId,
            addMinutes(now, 2),
            transaction,
        ),
    );
    assert.equal(retriedReservation.status, 'converted');
});

function enableOutletCache(t: TestContext) {
    // Substitute only the two Redis transports. Keep the real repository,
    // cache key, codec and transaction fences even on CI without Redis.
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        GREDICE_TEST_PUBLIC_CACHE: '1',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'outlet-a',
    };
    const payloads = new Map<string, string[]>();
    const state: { unavailable?: string; ttl?: number } = {};
    for (const store of ['gredice', 'plants'] as const) {
        const prefix = store.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'test';
        const client = redisFailFastClient(store, { timeoutMs: 2000 });
        assert.ok(client);
        delete process.env[`${prefix}_SILO_KV_REST_API_URL`];
        const revisions = new Map<string, string>();
        t.mock.method(
            client,
            'eval',
            async (script: string, [, key]: string[], args: string[]) => {
                if (store === state.unavailable) throw new Error('Offline');
                const tables: string[] = JSON.parse(args[0]);
                if (args.length === 2) {
                    if (script.includes('HSETNX')) {
                        for (const table of tables)
                            revisions.set(table, args[1]);
                    }
                    return ['epoch'];
                }
                const version = [
                    'epoch',
                    ...tables.map((table) => revisions.get(table) ?? '-'),
                ].join('/');
                if (args.length === 5) {
                    state.ttl = Number(args[4]);
                    payloads.set(key, args.slice(1, 4));
                    return 1;
                }
                const hit = payloads.get(key);
                return hit?.[0] === version ? hit : [version];
            },
        );
    }
    return { payloads, state };
}

test('production builds share anonymous inventory and recheck time, reservations and checkout events', async (t) => {
    const db = createTestDb();
    const now = new Date('2099-05-01T10:00:00Z');
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({ plantSortId, now });
    const scheduledId = await createPublishedOffer({
        plantSortId,
        now: addMinutes(now, 65),
    });
    const deletedId = await createPublishedOffer({ plantSortId, now });
    await db
        .update(outletOffers)
        .set({ isDeleted: true })
        .where(eq(outletOffers.id, deletedId));
    const draftId = await createPublishedOffer({ plantSortId, now });
    await updateOutletOffer(draftId, { status: 'draft' });
    await updateOutletOffer(offerId, { adminNotes: 'private-note' });
    const accountId = await createTestAccount();
    const { cart, cartItemId } = await createCartItem(accountId, plantSortId);
    const reserve = () =>
        reserveOutletOffer({ accountId, cartId: cart.id, cartItemId, offerId });
    t.mock.timers.enable({ apis: ['Date'], now });
    const first = await reserve();

    const { payloads, state } = enableOutletCache(t);
    const read = async (id = offerId, includeSoldOut = true) =>
        (await getPublicOutletOffers({ includeSoldOut })).find(
            (o) => o.id === id,
        );
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const cold = await read();
    assert.ok(cold && !('adminNotes' in cold));
    assert.equal(cold.reservedQuantity, 1);
    const coldQueries = queries.mock.callCount();
    assert.ok(coldQueries > 0);
    queries.mock.resetCalls();
    process.env.VERCEL_DEPLOYMENT_ID = 'outlet-b';
    assert.deepEqual(await read(), cold);
    assert.equal(await read(offerId, false), undefined);
    assert.equal(await read(scheduledId), undefined);
    t.mock.timers.setTime(addMinutes(now, 5).getTime());
    assert.equal((await read(scheduledId))?.remainingQuantity, 1);
    t.mock.timers.setTime(first.holdExpiresAt.getTime());
    assert.equal((await read(offerId, false))?.remainingQuantity, 1);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(payloads.size, 1);
    assert.equal(state.ttl, 86_400);
    t.diagnostic(
        JSON.stringify({ coldQueries, warmQueries: queries.mock.callCount() }),
    );

    const reservation = await reserve();
    assert.equal((await read())?.reservedQuantity, 1);
    const snapshot = outletAttemptSnapshot({
        cartId: cart.id,
        cartItemId,
        entityId: String(plantSortId),
        reservation,
    });
    // Creating the attempt writes only an event. A stale ordinary deadline
    // would incorrectly release stock on the next build.
    await createStripeCheckoutAttempt(snapshot, { accountId, now: new Date() });
    assert.equal((await read())?.reservedQuantity, 1);
    const [, , data] = [...payloads.values()][0];
    const decoded = decodeRedisCacheValue(JSON.parse(data));
    assert.ok(decoded.hit && Array.isArray(decoded.value));
    assert.ok(
        !decoded.value.some(
            ({ offer }) => offer.id === deletedId || offer.id === draftId,
        ),
    );
    const item = decoded.value.find(({ offer }) => offer.id === offerId);
    assert.deepEqual(item.holds, [{ quantity: 1, expiresAt: null }]);
    assert.doesNotMatch(
        JSON.stringify(decoded.value),
        /adminNotes|private-note|accountId|cartId|cartItemId|reservationId|heldOutletPrice|attemptId|stripeSession/,
    );
    queries.mock.resetCalls();
    process.env.VERCEL_DEPLOYMENT_ID = 'outlet-c';
    t.mock.timers.setTime(reservation.holdExpiresAt.getTime());
    assert.equal((await read())?.remainingQuantity, 0);
    assert.equal(queries.mock.callCount(), 0);

    await releaseStripeCheckoutAttempt({
        attemptId: snapshot.attemptId,
        cartId: cart.id,
        reason: 'cancelled',
        sessionId: null,
    });
    assert.equal((await read())?.remainingQuantity, 1);
    await reserve();
    assert.equal((await read())?.reservedQuantity, 1);
    state.unavailable = 'gredice';
    await convertOutletReservationForCartItem(cartItemId);
    state.unavailable = undefined;
    assert.equal((await read())?.soldQuantity, 1);
    assert.equal((await read())?.reservedQuantity, 0);
    queries.mock.resetCalls();
    state.unavailable = 'plants';
    assert.equal((await read())?.soldQuantity, 1);
    assert.ok(queries.mock.callCount() > 0);
    state.unavailable = undefined;
    queries.mock.resetCalls();
    process.env.VERCEL_ENV = 'preview';
    assert.equal((await read())?.soldQuantity, 1);
    assert.ok(queries.mock.callCount() > 0);
    await updateOutletOffer(scheduledId, { status: 'paused' });
    process.env.VERCEL_ENV = 'production';
    assert.equal(await read(scheduledId), undefined);
    queries.mock.resetCalls();
    t.mock.timers.setTime(cold.endAt.getTime());
    assert.equal(await read(), undefined);
    assert.equal(queries.mock.callCount(), 0);
});

test('outlet inventory logs one production lookup and its own SQL attempts', async (t) => {
    const db = createTestDb();
    const now = new Date('2199-05-01T10:00:00Z');
    t.mock.timers.enable({ apis: ['Date'], now });
    const plantSortId = await createTestPlantSort();
    const offerId = await createPublishedOffer({
        plantSortId,
        quantity: 2,
        now,
    });
    const accountId = await createTestAccount();
    const first = await createCartItem(accountId, plantSortId);
    const second = await createCartItem(accountId, plantSortId, true);
    const { state, payloads } = enableOutletCache(t);
    const logs = t.mock.method(console, 'info', () => {});
    const queries = t.mock.method(db._.session, 'prepareQuery');
    type Outcome = 'hit' | 'miss' | 'fallback';
    const record = (cache: Outcome, neonQueries: number, success = true) => [
        'outlet.inventory',
        JSON.stringify({ cache, neonQueries, success }),
    ];
    const check = async (cache: Outcome, neonQueries: number) => {
        logs.mock.resetCalls();
        queries.mock.resetCalls();
        const offers = await getPublicOutletOffers({ includeSoldOut: true });
        assert.equal(queries.mock.callCount(), neonQueries);
        assert.equal(logs.mock.callCount(), 1);
        assert.deepEqual(
            logs.mock.calls[0].arguments,
            record(cache, neonQueries),
        );
        return offers;
    };

    const cold = await check('miss', 2);
    process.env.VERCEL_DEPLOYMENT_ID = 'outlet-b';
    assert.deepEqual(await check('hit', 0), cold);
    for (const { cart, cartItemId } of [first, second]) {
        await reserveOutletOffer({
            accountId,
            cartId: cart.id,
            cartItemId,
            offerId,
        });
    }
    await check('miss', 4);
    await check('hit', 0);

    // A corrupt envelope and a lost witness both force the live path.
    const [payload] = payloads.values();
    payload[2] = 'invalid JSON';
    await check('fallback', 4);
    await check('hit', 0);
    state.unavailable = 'plants';
    await check('fallback', 4);
    logs.mock.resetCalls();
    queries.mock.resetCalls();
    await Promise.all([getPublicOutletOffers(), getPublicOutletOffers()]);
    assert.equal(queries.mock.callCount(), 8);
    assert.deepEqual(
        logs.mock.calls.map((call) => call.arguments),
        [record('fallback', 4), record('fallback', 4)],
    );
    state.unavailable = undefined;

    // A failed read must count only attempted statements, preserve the
    // original error and never log its contents, even if logging also fails.
    payloads.clear();
    queries.mock.resetCalls();
    logs.mock.resetCalls();
    const failure = new Error('private database details');
    queries.mock.mockImplementationOnce(() => {
        throw failure;
    }, 1);
    logs.mock.mockImplementationOnce(() => {
        throw new Error('logger failed');
    });
    await assert.rejects(getPublicOutletOffers(), (error) => error === failure);
    assert.equal(queries.mock.callCount(), 2);
    assert.equal(logs.mock.callCount(), 1);
    assert.deepEqual(logs.mock.calls[0].arguments, record('miss', 2, false));

    t.mock.timers.setTime(addMinutes(now, 60).getTime());
    assert.deepEqual(await check('miss', 1), []);
    logs.mock.mockImplementation(() => {
        throw new Error('logger failed');
    });
    assert.deepEqual(await check('hit', 0), []);
    process.env.VERCEL_ENV = 'preview';
    logs.mock.resetCalls();
    await getPublicOutletOffers();
    assert.equal(logs.mock.callCount(), 0);
});
