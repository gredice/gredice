const discoveryInterval = 5 * 60_000;
const activeInterval = 60_000;

type AdventPeriod = {
    status: 'upcoming' | 'active' | 'closed';
    serverTime: string;
    startsAt: string;
    endsAt: string;
    nextOpensAt: string | null;
};

export function getAdventRefreshInterval(
    campaign: AdventPeriod | null | undefined,
    receivedAt: number,
    now = Date.now(),
) {
    if (!campaign || campaign.status === 'closed') return discoveryInterval;

    const active = campaign.status === 'active';
    const boundary = active
        ? (campaign.nextOpensAt ?? campaign.endsAt)
        : campaign.startsAt;
    const remaining =
        Date.parse(boundary) -
        Date.parse(campaign.serverTime) -
        Math.max(0, now - receivedAt);
    const interval = active ? activeInterval : discoveryInterval;
    if (!Number.isFinite(remaining)) return interval;

    // At a boundary, fetch fresh state instead of deriving the next day locally.
    return Math.max(1_000, Math.min(interval, remaining));
}
