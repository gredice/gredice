import { z } from 'zod';

export const adventCampaignIdSchema = z
    .string()
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const adventCampaignDaySchema = z.int().min(1).max(24);

const maxPostgresInteger = 2_147_483_647;
const rewardAmountSchema = z.int().positive().max(maxPostgresInteger);
export const advent2026OutletCouponDiscountPercent = 25;
export const advent2026OutletCouponExpiresAt = '2027-06-01T22:00:00.000Z';

export const adventCampaignRewardSchema = z.discriminatedUnion('kind', [
    z.strictObject({
        kind: z.literal('sunflowers'),
        amount: rewardAmountSchema,
    }),
    z.strictObject({
        kind: z.literal('inventory'),
        entityTypeName: z.enum(['block', 'plantSort']),
        entityId: z
            .string()
            .regex(/^[1-9]\d{0,9}$/)
            .refine((value) => Number(value) <= maxPostgresInteger),
        amount: rewardAmountSchema,
        title: z.string().trim().min(1).max(160),
    }),
    z.strictObject({
        kind: z.literal('outlet-seedling-coupon'),
        discountPercent: z.literal(advent2026OutletCouponDiscountPercent),
        expiresAt: z.literal(advent2026OutletCouponExpiresAt),
        title: z.string().trim().min(1).max(160),
    }),
]);

export const adventCampaignReceiptSchema = z.object({
    campaignId: adventCampaignIdSchema,
    day: adventCampaignDaySchema,
    openedAt: z.iso.datetime(),
    rewards: z.array(adventCampaignRewardSchema).min(1),
});

export const adventOutletCouponReservationSchema = z.object({
    campaignId: adventCampaignIdSchema,
    day: adventCampaignDaySchema,
    reservationId: rewardAmountSchema,
    expiresAt: z.iso.datetime(),
});

export type AdventCampaignReward = z.infer<typeof adventCampaignRewardSchema>;
export type AdventCampaignReceipt = z.infer<typeof adventCampaignReceiptSchema>;
export type AdventOutletCouponReservation = z.infer<
    typeof adventOutletCouponReservationSchema
>;
