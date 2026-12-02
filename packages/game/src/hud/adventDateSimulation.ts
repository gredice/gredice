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
const endsAt = startsAt + (dayCount + 1) * dayDuration;
const rulesUrl =
    process.env.NEXT_PUBLIC_ADVENT_SIMULATION_RULES_URL ||
    'https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026';

const inputFormatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});
const offsetFormatter = new Intl.DateTimeFormat('en', {
    timeZone,
    timeZoneName: 'longOffset',
});

export const adventSimulationPresets = [
    { label: 'Prije Adventa', date: `${year}-11-30T12:00` },
    { label: '1. prosinca', date: `${year}-12-01T12:00` },
    { label: '12. prosinca', date: `${year}-12-12T12:00` },
    { label: '24. prosinca', date: `${year}-12-24T12:00` },
    { label: 'Nakon Adventa', date: `${year}-12-26T00:00` },
];

export type AdventSimulationScenario =
    | 'calendar'
    | 'loading'
    | 'load-error'
    | 'open-error';

export function formatAdventSimulationInputValue(date: Date) {
    return inputFormatter.format(date).replace(' ', 'T');
}

export function parseAdventSimulationInputValue(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(value)) return null;
    const wallTime = Date.parse(`${value}:00Z`);
    if (!Number.isFinite(wallTime)) return null;

    // Try both sides of any clock change. A duplicated local time picks the
    // earlier instant, and a skipped or invalid local time has no match.
    for (const reference of [wallTime - dayDuration, wallTime + dayDuration]) {
        const offset = offsetFormatter
            .formatToParts(reference)
            .find(({ type }) => type === 'timeZoneName')?.value;
        const date = new Date(`${value}:00${offset?.slice(3) || 'Z'}`);
        if (
            Number.isFinite(date.getTime()) &&
            formatAdventSimulationInputValue(date) === value
        )
            return date;
    }
    return null;
}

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
    const decemberDay = Math.floor((now - startsAt) / dayDuration) + 1;
    const today =
        status === 'active' && decemberDay <= dayCount ? decemberDay : null;
    const days = Array.from(
        { length: dayCount },
        (_, index): AdventCalendarDay => {
            const day = index + 1;
            const opensAt = startsAt + index * dayDuration;
            const closesAt = opensAt + 2 * dayDuration;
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
