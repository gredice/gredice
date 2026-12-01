import { clientAuthenticated } from '@gredice/client';

export type AdventScope = {
    accountId: string;
    campaignId: string;
    userId: string;
};

type AdventReminderRoute = ReturnType<
    typeof clientAuthenticated
>['api']['advent-reminders'][':campaignId'];
export type AdventReminderPreferences = Parameters<
    AdventReminderRoute['$put']
>[0]['json']['settings'];
export const defaultAdventReminderPreferences = {
    enabled: false,
    channel: 'in_app',
    minuteOfDay: 18 * 60,
    timeZone: 'Europe/Zagreb',
} satisfies AdventReminderPreferences;

export class AdventRequestError extends Error {
    constructor(
        readonly status: number,
        readonly code?: string,
    ) {
        super(`Advent request failed (${status})`);
    }

    static async from(response: Response) {
        const body: unknown = await response.json().catch(() => null);
        const code =
            body &&
            typeof body === 'object' &&
            'code' in body &&
            typeof body.code === 'string'
                ? body.code
                : undefined;
        return new AdventRequestError(response.status, code);
    }
}

export function isAdventAuthorityError(error: unknown) {
    return (
        error instanceof AdventRequestError &&
        (error.status === 401 ||
            error.status === 403 ||
            error.status === 404 ||
            error.code === 'ADVENT_ACCOUNT_CHANGED')
    );
}

function adventCampaignRoute(campaignId: string) {
    return {
        route: clientAuthenticated().api.occasions.advent.campaigns[
            ':campaignId'
        ],
        param: { campaignId },
    };
}

export function adventCalendarQuery(scope: AdventScope | null) {
    return {
        queryKey: [
            'occasions',
            'advent',
            'campaigns',
            scope?.campaignId,
            scope?.accountId,
            scope?.userId,
        ],
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
            if (!scope) throw new Error('Advent campaign scope is unavailable');

            const { route, param } = adventCampaignRoute(scope.campaignId);
            const response = await route.$get(
                { param, query: { expectedAccountId: scope.accountId } },
                { init: { signal } },
            );
            if (!response.ok) throw await AdventRequestError.from(response);

            const calendar = await response.json();
            if (calendar.accountId !== scope.accountId)
                throw new AdventRequestError(409, 'ADVENT_ACCOUNT_CHANGED');
            if (calendar.campaign.id !== scope.campaignId)
                throw new AdventRequestError(404, 'ADVENT_CAMPAIGN_NOT_FOUND');

            return calendar;
        },
    };
}

export type AdventCalendar = Awaited<
    ReturnType<ReturnType<typeof adventCalendarQuery>['queryFn']>
>;
export type AdventCalendarDay = AdventCalendar['days'][number];
export type AdventReceipt = NonNullable<AdventCalendarDay['receipt']>;
export type AdventReward = AdventReceipt['rewards'][number];

export async function postAdventDay(scope: AdventScope, day: number) {
    const { route, param } = adventCampaignRoute(scope.campaignId);
    const response = await route.open.$post({
        param,
        json: { day, expectedAccountId: scope.accountId },
    });
    if (!response.ok) throw await AdventRequestError.from(response);

    const { accountId, receipt, finalReward } = await response.json();
    if (
        accountId !== scope.accountId ||
        receipt.campaignId !== scope.campaignId ||
        receipt.day !== day
    ) {
        throw new Error('Unexpected Advent reward receipt');
    }

    return { receipt, finalReward };
}

type AdventOpenResult = Awaited<ReturnType<typeof postAdventDay>>;

export function isAdventOpenUncertain(error: unknown) {
    if (
        error instanceof AdventRequestError &&
        error.code === 'ADVENT_REWARD_UNAVAILABLE'
    )
        return false;

    return (
        !(error instanceof AdventRequestError) ||
        error.status >= 500 ||
        error.status === 408 ||
        error.status === 429
    );
}

export async function openAdventDayWithRecovery(
    post: () => Promise<AdventOpenResult>,
    recoverReceipt: () => Promise<AdventOpenResult | null>,
) {
    try {
        return await post();
    } catch (error) {
        if (isAdventOpenUncertain(error)) {
            const receipt = await recoverReceipt().catch(() => null);
            if (receipt) return receipt;
        }
        throw error;
    }
}
