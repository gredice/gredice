import 'server-only';
import { TZDate } from '@date-fns/tz';
import {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    adventCampaignRewardSchema,
} from '@gredice/storage';
import { z } from 'zod';

export const ADVENT_2026_CALENDAR_ID = 'calendar-2026';
export const ADVENT_CAMPAIGN_DAYS = 24;
const year = 2026;
const timeZone = 'Europe/Zagreb';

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
                .array(adventCampaignRewardSchema)
                .min(1)
                .refine((rewards) => {
                    const identities = rewards.map((reward) =>
                        reward.kind === 'sunflowers'
                            ? reward.kind
                            : `${reward.entityTypeName}:${reward.entityId}`,
                    );
                    return new Set(identities).size === identities.length;
                }),
        )
        .length(ADVENT_CAMPAIGN_DAYS),
});

type AdventCampaignConfig = z.infer<typeof configSchema>;

function decemberMidnight(day: number) {
    return new Date(new TZDate(year, 11, day, 0, 0, 0, 0, timeZone).getTime());
}

const dayWindows = Array.from({ length: ADVENT_CAMPAIGN_DAYS }, (_, index) => ({
    day: index + 1,
    opensAt: decemberMidnight(index + 1),
    closesAt: decemberMidnight(index + 2),
}));
const startsAt = decemberMidnight(1);
const endsAt = decemberMidnight(ADVENT_CAMPAIGN_DAYS + 1);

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

export function getEnabledAdventCampaign(env: NodeJS.ProcessEnv = process.env) {
    if (
        env.GREDICE_ADVENT_2026_ENABLED !== 'true' ||
        !env.GREDICE_ADVENT_2026_CONFIG
    ) {
        return null;
    }
    return parseAdventCampaignConfig(env.GREDICE_ADVENT_2026_CONFIG);
}

export function getAdventCampaignOverview(
    campaign: AdventCampaignConfig,
    now: Date,
) {
    const currentDay = dayWindows.find(
        ({ opensAt, closesAt }) => opensAt <= now && now < closesAt,
    );
    const nextDay = dayWindows.find(({ opensAt }) => now < opensAt);
    const status: 'upcoming' | 'active' | 'closed' =
        now < startsAt ? 'upcoming' : now < endsAt ? 'active' : 'closed';
    return {
        id: ADVENT_2026_CALENDAR_ID,
        year,
        timeZone,
        rulesUrl: campaign.rulesUrl,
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
    receipts: readonly AdventCampaignReceipt[],
) {
    const receiptsByDay = new Map(
        receipts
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
        finalReward: { status: 'not_offered' as const },
    };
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
    return rewards;
}
