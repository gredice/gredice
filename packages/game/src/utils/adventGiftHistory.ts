import type {
    AdventCalendar,
    AdventReceipt,
} from '../hooks/adventCampaignRequests';

export function getAdventGiftHistory(calendar: AdventCalendar) {
    return calendar.days.flatMap((day) =>
        day.status === 'opened' &&
        day.receipt?.campaignId === calendar.campaign.id
            ? [day.receipt]
            : [],
    );
}

export function getAdventDecorationProgress(
    receipts: readonly AdventReceipt[],
    historical?: {
        openedCount: number;
        days: readonly { day: number; opened: boolean }[];
    },
    variant?: number | null,
) {
    const currentCount = new Set(receipts.map(({ day }) => day)).size;
    return {
        openDays:
            (variant ?? 0) > 99
                ? 24
                : Math.max(currentCount, historical?.openedCount ?? 0),
        showStar:
            receipts.some(({ day }) => day === 24) ||
            Boolean(
                historical?.days.some(
                    ({ day, opened }) => day === 24 && opened,
                ),
            ),
    };
}
