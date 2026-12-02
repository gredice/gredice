import 'server-only';

import { randomInt } from 'node:crypto';
import { TZDate } from '@date-fns/tz';
import {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    advent2026OutletCouponDiscountPercent,
    advent2026OutletCouponExpiresAt,
    adventCampaignRewardSchema,
} from '@gredice/storage';
import { z } from 'zod';
import rewardSchedule from './advent2026.rewardSchedule.json';

export const ADVENT_2026_CALENDAR_ID = 'calendar-2026';
export const ADVENT_CAMPAIGN_DAYS = 24;
export const ADVENT_2026_CAMPAIGN_YEAR = 2026;
const timeZone = 'Europe/Zagreb';

const outletCoupon = {
    kind: 'outlet-seedling-coupon',
    discountPercent: advent2026OutletCouponDiscountPercent,
    expiresAt: advent2026OutletCouponExpiresAt,
    title: '25 % popusta na Outlet presadnice',
} satisfies AdventCampaignReward;

function rewardIdentity(reward: AdventCampaignReward) {
    switch (reward.kind) {
        case 'sunflowers':
            return `sunflowers:${reward.amount}`;
        case 'inventory':
            return `${reward.entityTypeName}:${reward.entityId}`;
        case 'outlet-seedling-coupon':
            return reward.kind;
    }
}

const configSchema = z.strictObject({
    rulesUrl: z.url({ protocol: /^https$/ }).refine((value) => {
        const url = new URL(value);
        return (
            ['gredice.com', 'www.gredice.com'].includes(url.host) &&
            !url.username &&
            !url.password &&
            !url.search &&
            !url.hash &&
            /^\/legalno\/natjecaji\/[a-z\d-]+\/?$/.test(url.pathname) &&
            !/2025/.test(url.pathname)
        );
    }),
    rewardsByDay: z
        .array(
            z
                .array(
                    adventCampaignRewardSchema.refine(
                        (reward) => reward.kind !== 'outlet-seedling-coupon',
                    ),
                )
                .min(2)
                .refine(
                    (rewards) =>
                        new Set(rewards.map(rewardIdentity)).size ===
                        rewards.length,
                ),
        )
        .length(ADVENT_CAMPAIGN_DAYS),
    outletCouponDays: z
        .array(z.number().int().min(1).max(ADVENT_CAMPAIGN_DAYS))
        .refine((days) => new Set(days).size === days.length)
        .default([]),
});

type AdventCampaignConfig = z.infer<typeof configSchema>;

// Amend only these two dates in the active, private campaign manifest.
const addedGiftBoxDayRewards = new Map(
    [11, 17].map((day) => [
        day,
        configSchema.shape.rewardsByDay.element.parse(
            rewardSchedule.rewardsByDay[day - 1],
        ),
    ]),
);

function decemberMidnight(day: number) {
    return new Date(
        new TZDate(
            ADVENT_2026_CAMPAIGN_YEAR,
            11,
            day,
            0,
            0,
            0,
            0,
            timeZone,
        ).getTime(),
    );
}

const dayWindows = Array.from({ length: ADVENT_CAMPAIGN_DAYS }, (_, index) => ({
    day: index + 1,
    opensAt: decemberMidnight(index + 1),
    scheduledDayEndsAt: decemberMidnight(index + 2),
    closesAt: decemberMidnight(index + 3),
}));
const startsAt = decemberMidnight(1);
const endsAt = decemberMidnight(ADVENT_CAMPAIGN_DAYS + 2);

export function getAdventScheduledDay(now: Date) {
    return dayWindows.find(
        ({ opensAt, scheduledDayEndsAt }) =>
            opensAt <= now && now < scheduledDayEndsAt,
    );
}

export function parseAdventCampaignConfig(
    value: string,
): AdventCampaignConfig | null {
    if (Buffer.byteLength(value, 'utf8') > 64_000) return null;
    try {
        const result = configSchema.safeParse(JSON.parse(value));
        return result.success ? result.data : null;
    } catch {
        return null;
    }
}

type AdventCampaignEnvironment = Readonly<
    Partial<
        Record<
            'GREDICE_ADVENT_2026_ENABLED' | 'GREDICE_ADVENT_2026_CONFIG',
            string
        >
    >
>;

export function getEnabledAdventCampaign(
    env: AdventCampaignEnvironment = {
        GREDICE_ADVENT_2026_CONFIG: process.env.GREDICE_ADVENT_2026_CONFIG,
        GREDICE_ADVENT_2026_ENABLED: process.env.GREDICE_ADVENT_2026_ENABLED,
    },
) {
    if (
        env.GREDICE_ADVENT_2026_ENABLED !== 'true' ||
        !env.GREDICE_ADVENT_2026_CONFIG
    ) {
        return null;
    }
    const campaign = parseAdventCampaignConfig(env.GREDICE_ADVENT_2026_CONFIG);
    if (!campaign) return null;

    return {
        ...campaign,
        rewardsByDay: campaign.rewardsByDay.map(
            (rewards, index) =>
                addedGiftBoxDayRewards.get(index + 1) ?? rewards,
        ),
    };
}

export function getAdventCampaignOverview(
    campaign: AdventCampaignConfig,
    now: Date,
) {
    const currentDay = getAdventScheduledDay(now);
    const nextDay = dayWindows.find(({ opensAt }) => now < opensAt);
    const status: 'upcoming' | 'active' | 'closed' =
        now < startsAt ? 'upcoming' : now < endsAt ? 'active' : 'closed';
    return {
        id: ADVENT_2026_CALENDAR_ID,
        year: ADVENT_2026_CAMPAIGN_YEAR,
        timeZone,
        rulesUrl: campaign.rulesUrl,
        privacyUrl: `${campaign.rulesUrl}#privatnost`,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        status,
        today: currentDay?.day ?? null,
        nextOpensAt: nextDay?.opensAt.toISOString() ?? null,
        serverTime: now.toISOString(),
    };
}

export function getAdventCampaignStatus(
    campaign: AdventCampaignConfig,
    now: Date,
    progress: {
        receipts: readonly AdventCampaignReceipt[];
        physicalGiftEarned: boolean;
    },
) {
    const receiptsByDay = new Map(
        progress.receipts
            .filter((receipt) => receipt.campaignId === ADVENT_2026_CALENDAR_ID)
            .map((receipt) => [receipt.day, receipt]),
    );
    const days = dayWindows.map(({ day, opensAt, closesAt }) => {
        const receipt = receiptsByDay.get(day) ?? null;
        let status: 'future' | 'available' | 'missed' | 'opened';
        if (receipt) status = 'opened';
        else if (now < opensAt) status = 'future';
        else if (now < closesAt) status = 'available';
        else status = 'missed';
        return {
            day,
            opensAt: opensAt.toISOString(),
            closesAt: closesAt.toISOString(),
            status,
            receipt,
        };
    });
    return {
        campaign: getAdventCampaignOverview(campaign, now),
        days,
        openedCount: days.filter(({ receipt }) => receipt !== null).length,
        finalReward: getAdventFinalRewardStatus(
            now,
            receiptsByDay.keys(),
            progress.physicalGiftEarned,
        ),
    };
}

export function getAdventFinalRewardStatus(
    now: Date,
    openedDays: Iterable<number>,
    physicalGiftEarned: boolean,
) {
    const opened = new Set(openedDays);
    const missedDay = dayWindows.some(
        ({ day, closesAt }) => closesAt <= now && !opened.has(day),
    );
    const status: 'earned' | 'eligible' | 'not_eligible' = physicalGiftEarned
        ? 'earned'
        : missedDay
          ? 'not_eligible'
          : 'eligible';
    return { status };
}

export class AdventDayUnavailableError extends Error {}

export function resolveAdventCampaignRewards(
    campaign: AdventCampaignConfig,
    day: number,
    now: Date,
): AdventCampaignReward[] {
    const window = dayWindows[day - 1];
    const rewards = campaign.rewardsByDay[day - 1];
    if (!window || !rewards || now < window.opensAt || now >= window.closesAt) {
        throw new AdventDayUnavailableError(
            'Advent day is outside its opening window',
        );
    }
    const selected = rewards.at(randomInt(rewards.length));
    if (!selected) {
        throw new Error('Configured Advent day has no gift variant');
    }
    return campaign.outletCouponDays.includes(day)
        ? [selected, outletCoupon]
        : [selected];
}
