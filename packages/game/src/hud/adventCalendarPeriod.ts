type AdventPeriod = {
    status: 'upcoming' | 'active' | 'closed';
    serverTime: string;
    startsAt: string;
    endsAt: string;
    nextOpensAt: string | null;
};

export function getAdventRefreshAt(
    campaign: AdventPeriod | null | undefined,
    receivedAt: number,
    days: readonly { closesAt: string }[] = [],
) {
    if (!campaign || campaign.status === 'closed') return null;

    const serverTime = Date.parse(campaign.serverTime);
    let boundary = Date.parse(
        campaign.status === 'upcoming'
            ? campaign.startsAt
            : (campaign.nextOpensAt ?? campaign.endsAt),
    );
    // Doors can expire during the final grace period even if none will open.
    for (const { closesAt } of days) {
        const closingTime = Date.parse(closesAt);
        if (closingTime > serverTime && closingTime < boundary) {
            boundary = closingTime;
        }
    }

    const remaining = boundary - serverTime;
    // Use the server clock offset so a skewed device still refreshes at the door boundary.
    return Number.isFinite(remaining) && remaining > 0
        ? receivedAt + remaining
        : null;
}
