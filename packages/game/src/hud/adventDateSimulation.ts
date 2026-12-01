import type { GameFeatureFlags } from '../GameFlagsContext';
import type {
    AdventCalendar,
    AdventCalendarDay,
    AdventReceipt,
} from '../hooks/adventCampaignRequests';

const campaignId = 'advent-simulation-2026';
const accountId = 'advent-simulation';
const year = 2026;
const timeZone = 'Europe/Zagreb';
// Every day in this fixed December fixture uses the same Zagreb UTC offset.
const startsAt = Date.parse('2026-12-01T00:00:00+01:00');
const dayDuration = 24 * 60 * 60 * 1000;
const dayCount = 24;
const endsAt = startsAt + dayCount * dayDuration;
const rulesUrl =
    'https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026';

export type AdventSimulationCalendar = AdventCalendar & {
    source: 'simulation';
};

export function getAdventSimulationDate(
    {
        enableDebugHudFlag,
        enableAdventCalendarDateSimulationFlag,
    }: GameFeatureFlags,
    freezeTime: Date | null | undefined,
) {
    return enableDebugHudFlag &&
        enableAdventCalendarDateSimulationFlag &&
        freezeTime &&
        Number.isFinite(freezeTime.getTime())
        ? freezeTime
        : null;
}

export function getAdventSimulationCalendar(
    date: Date,
    receipts: readonly AdventReceipt[],
): AdventSimulationCalendar {
    const now = date.getTime();
    const status =
        now < startsAt ? 'upcoming' : now < endsAt ? 'active' : 'closed';
    const today =
        status === 'active'
            ? Math.floor((now - startsAt) / dayDuration) + 1
            : null;
    const days = Array.from(
        { length: dayCount },
        (_, index): AdventCalendarDay => {
            const day = index + 1;
            const opensAt = startsAt + index * dayDuration;
            const closesAt = opensAt + dayDuration;
            const receipt =
                now >= opensAt
                    ? (receipts.find((entry) => entry.day === day) ?? null)
                    : null;

            let dayStatus: AdventCalendarDay['status'];
            if (receipt) dayStatus = 'opened';
            else if (now < opensAt) dayStatus = 'future';
            else if (now < closesAt) dayStatus = 'available';
            else dayStatus = 'missed';

            return {
                day,
                opensAt: new Date(opensAt).toISOString(),
                closesAt: new Date(closesAt).toISOString(),
                status: dayStatus,
                receipt,
            };
        },
    );
    const finalRewardStatus = days.every(({ status }) => status === 'opened')
        ? 'earned'
        : days.some(({ status }) => status === 'missed')
          ? 'not_eligible'
          : 'eligible';

    return {
        source: 'simulation',
        accountId,
        campaign: {
            id: campaignId,
            year,
            timeZone,
            rulesUrl,
            privacyUrl: `${rulesUrl}#privatnost`,
            startsAt: new Date(startsAt).toISOString(),
            endsAt: new Date(endsAt).toISOString(),
            status,
            today,
            nextOpensAt:
                days.find(({ status }) => status === 'future')?.opensAt ?? null,
            serverTime: date.toISOString(),
        },
        days,
        openedCount: days.filter(({ receipt }) => receipt !== null).length,
        finalReward: { status: finalRewardStatus },
    };
}

export function getAdventSimulationReceipt(
    calendar: AdventSimulationCalendar,
    day: number,
): AdventReceipt | null {
    const calendarDay = calendar.days.find((entry) => entry.day === day);
    if (calendarDay?.receipt) return calendarDay.receipt;
    if (calendarDay?.status !== 'available') return null;

    return {
        campaignId,
        day,
        openedAt: calendar.campaign.serverTime,
        rewards: [{ kind: 'sunflowers', amount: day * 10 }],
    };
}
