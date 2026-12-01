import { and, eq, sql } from 'drizzle-orm';
import {
    type AdventOutletCouponReservation,
    adventOutletCouponReservationSchema,
} from '../adventCampaignContract';
import { events, outletOfferReservations } from '../schema';
import type { AccountDeletionFenceTransaction } from './accountDeletionFenceRepo';
import { getAdventCampaignReceipts } from './adventCampaignsRepo';
import { createEvent, knownEvents, knownEventTypes } from './events';

const campaignId = 'calendar-2026';

export async function getAdventOutletCouponOptions({
    accountId,
    existingReservationId,
    now,
    tx,
}: {
    accountId: string;
    existingReservationId?: number;
    now: Date;
    tx: AccountDeletionFenceTransaction;
}) {
    const receipts = await getAdventCampaignReceipts(accountId, campaignId, tx);
    const coupons = receipts.flatMap((receipt) => {
        const reward = receipt.rewards.find(
            (reward) => reward.kind === 'outlet-seedling-coupon',
        );
        return reward
            ? [{ day: receipt.day, openedAt: receipt.openedAt, ...reward }]
            : [];
    });
    if (coupons.length === 0) {
        return null;
    }

    // Called after the Outlet offer/reservation locks. Every checkout path
    // claims a coupon here, so separate carts for the same account serialize.
    if (
        process.env.TEST_ENV !== '1' ||
        process.env.GREDICE_TEST_DB_PROVIDER !== 'pglite'
    ) {
        await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${`advent-outlet-coupon:${accountId}`}))`,
        );
    }
    const assignments = await tx
        .select({ data: events.data, status: outletOfferReservations.status })
        .from(events)
        .leftJoin(
            outletOfferReservations,
            eq(
                sql`${events.data}->>'reservationId'`,
                sql`${outletOfferReservations.id}::text`,
            ),
        )
        .where(
            and(
                eq(events.aggregateId, accountId),
                eq(
                    events.type,
                    knownEventTypes.occasions.adventOutletCouponReserved,
                ),
                eq(sql`${events.data}->>'campaignId'`, campaignId),
            ),
        );

    const unavailableDays = new Set<number>();
    let existingCoupon: AdventOutletCouponReservation | undefined;
    for (const { data, status } of assignments) {
        const assignment = adventOutletCouponReservationSchema.parse(data);
        if (status !== 'released') {
            unavailableDays.add(assignment.day);
        }
        if (assignment.reservationId === existingReservationId) {
            existingCoupon = assignment;
        }
    }
    const availableCoupon = coupons.find(
        ({ day, openedAt, expiresAt }) =>
            !unavailableDays.has(day) &&
            Date.parse(openedAt) <= now.getTime() &&
            now.getTime() < Date.parse(expiresAt),
    );

    return { availableCoupon, existingCoupon };
}

export async function recordAdventOutletCouponReservation({
    accountId,
    day,
    expiresAt,
    reservationId,
    tx,
}: {
    accountId: string;
    day: number;
    expiresAt: string;
    reservationId: number;
    tx: AccountDeletionFenceTransaction;
}) {
    await createEvent(
        knownEvents.occasions.adventOutletCouponReservedV1(accountId, {
            campaignId,
            day,
            expiresAt,
            reservationId,
        }),
        tx,
    );
}
