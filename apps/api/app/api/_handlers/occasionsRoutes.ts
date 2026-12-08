import { adventTreeEntityId } from '@gredice/js/adventGiftBoxes';
import {
    AccountDeletionInProgressError,
    AccountNotFoundError,
    AdventCampaignInventoryUnavailableError,
    getAdventCampaignProgress,
    openAdventCampaignDay,
} from '@gredice/storage';
import { z } from 'zod';
import { authSecurity, publicSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import {
    defineApiRoute,
    type MiddlewareHandler,
} from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';
import {
    ADVENT_CALENDAR_2025_ID,
    ADVENT_TOTAL_DAYS,
    getAdventCalendar2025Status,
    getAdventOccasionOverview,
} from '../../../lib/occasions/advent2025';
import {
    ADVENT_2026_CALENDAR_ID,
    ADVENT_2026_CAMPAIGN_YEAR,
    ADVENT_CAMPAIGN_DAYS,
    AdventDayUnavailableError,
    getAdventCampaignOverview,
    getAdventCampaignStatus,
    getAdventFinalRewardStatus,
    getEnabledAdventCampaign,
    resolveAdventCampaignRewards,
} from '../../../lib/occasions/adventCampaign';

const route = defineApiRoute<{ Variables: OccasionVariables }>();

const campaignNotFound = {
    code: 'ADVENT_CAMPAIGN_NOT_FOUND',
    message: 'Adventski kalendar nije dostupan.',
};
const accountChanged = {
    code: 'ADVENT_ACCOUNT_CHANGED',
    message: 'Račun se promijenio. Ponovno otvori Adventski kalendar.',
};
const registeredAccountRequired = {
    code: 'ADVENT_REGISTERED_ACCOUNT_REQUIRED',
    message: 'Za sudjelovanje je potreban registrirani račun.',
};
const expectedAccount = z.strictObject({ expectedAccountId: z.uuid() });
const openDayRequest = expectedAccount.extend({
    day: z.number().int().min(1).max(ADVENT_CAMPAIGN_DAYS),
});
const defaults = {
    authValidator,
    getAdventCalendar2025Status,
    getEnabledAdventCampaign,
    getAdventCampaignProgress,
    openAdventCampaignDay,
    now: () => new Date(),
};
type OccasionVariables = AuthVariables & {
    adventCampaign: NonNullable<ReturnType<typeof getEnabledAdventCampaign>>;
};

export function createOccasionsRoutes(
    dependencies: typeof defaults = defaults,
) {
    const privateResponses: MiddlewareHandler<{
        Variables: OccasionVariables;
    }> = async (context, next) => {
        context.header('Cache-Control', 'private, no-store');
        await next();
    };

    const loadAdventCampaign: MiddlewareHandler<{
        Variables: OccasionVariables;
    }> = async (context, next) => {
        context.header('Cache-Control', 'private, no-store');
        const campaign = dependencies.getEnabledAdventCampaign();
        if (!campaign) return context.json(campaignNotFound, 404);
        context.set('adventCampaign', campaign);
        await next();
    };

    return {
        getRoot: route(
            '/',
            describeRoute({
                description: 'List public occasions.',
                responses: paginationResponse({
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        naziv: { type: 'string' },
                    },
                }),
            }),
            zValidator('query', z.object(paginationQuery())),
            (context) => {
                const { cursor, limit } = context.req.valid('query');
                const codec = cursorCodec('occasions', z.string());
                const afterId =
                    cursor === undefined ? undefined : codec.decode(cursor);
                const items = [getAdventOccasionOverview()].filter(
                    (item) => afterId === undefined || item.id > afterId,
                );
                return context.json(
                    cursorPage(items, limit, (item) => codec.encode(item.id)),
                );
            },
        ),
        getAdvent: route(
            '/advent',
            describeRoute({
                description: 'Osnovne informacije o adventu',
            }),
            (context) => context.json(getAdventOccasionOverview()),
        ),
        getAdventCalendar2025: route(
            `/advent/${ADVENT_CALENDAR_2025_ID}`,
            describeRoute({
                description: 'Status adventskog kalendara 2025',
                security: authSecurity,
                responses: {
                    200: { description: 'Read-only calendar history.' },
                    400: { description: 'Invalid expected account.' },
                    401: { description: 'Authentication required.' },
                    409: { description: 'The active account changed.' },
                },
            }),
            privateResponses,
            dependencies.authValidator(['user', 'admin']),
            zValidator(
                'query',
                z.object({ expectedAccountId: z.uuid().optional() }),
            ),
            async (context) => {
                const { accountId } = context.get('authContext');
                const { expectedAccountId } = context.req.valid('query');
                if (
                    expectedAccountId !== undefined &&
                    expectedAccountId !== accountId
                ) {
                    return context.json(accountChanged, 409);
                }
                const status =
                    await dependencies.getAdventCalendar2025Status(accountId);
                return context.json(status);
            },
        ),
        postAdventCalendar2025Open: route(
            `/advent/${ADVENT_CALENDAR_2025_ID}/open`,
            describeRoute({
                description:
                    'Historical Advent 2025 award mutation. The campaign is closed and this endpoint no longer performs writes.',
            }),
            authValidator(['user', 'admin']),
            zValidator(
                'json',
                z.object({
                    day: z.number().int().min(1).max(ADVENT_TOTAL_DAYS),
                }),
            ),
            (context) =>
                context.json(
                    {
                        code: 'ADVENT_CALENDAR_CLOSED',
                        message: 'Adventski kalendar 2025 je zatvoren.',
                    },
                    410,
                ),
        ),
        getAdventActive: route(
            '/advent/active',
            describeRoute({
                description:
                    'Discover the enabled Advent campaign and its server-side opening window.',
                security: publicSecurity,
                responses: {
                    200: {
                        description:
                            'Campaign schedule, or null when disabled or unconfigured.',
                    },
                },
            }),
            (context) => {
                context.header('Cache-Control', 'no-store');
                const campaign = dependencies.getEnabledAdventCampaign();
                return context.json({
                    campaign: campaign
                        ? getAdventCampaignOverview(
                              campaign,
                              dependencies.now(),
                          )
                        : null,
                });
            },
        ),
        getAdventCampaignsByCampaignId: route(
            '/advent/campaigns/:campaignId',
            loadAdventCampaign,
            describeRoute({
                description:
                    'Read day availability, confirmed gifts, and physical gift eligibility for the authenticated account.',
                security: authSecurity,
                responses: {
                    200: {
                        description:
                            'Authoritative day state and existing receipts.',
                    },
                    400: { description: 'Invalid expected account.' },
                    401: { description: 'Authentication required.' },
                    403: { description: 'A registered account is required.' },
                    404: { description: 'Unknown or disabled campaign.' },
                    409: { description: 'The active account changed.' },
                },
            }),
            dependencies.authValidator(['user', 'admin']),
            zValidator('query', expectedAccount),
            async (context) => {
                const campaignId = context.req.param('campaignId');
                if (campaignId !== ADVENT_2026_CALENDAR_ID)
                    return context.json(campaignNotFound, 404);
                const { accountId, user } = context.get('authContext');
                if (context.req.valid('query').expectedAccountId !== accountId)
                    return context.json(accountChanged, 409);
                if (user.isTemporary)
                    return context.json(registeredAccountRequired, 403);
                const progress = await dependencies.getAdventCampaignProgress(
                    accountId,
                    campaignId,
                );
                return context.json({
                    accountId,
                    ...getAdventCampaignStatus(
                        context.get('adventCampaign'),
                        dependencies.now(),
                        progress,
                    ),
                });
            },
        ),
        postAdventCampaignsByCampaignIdOpen: route(
            '/advent/campaigns/:campaignId/open',
            loadAdventCampaign,
            describeRoute({
                description:
                    'Open an Advent door on its scheduled day or the following day to grant its daily gift and any guaranteed bonus, or return the saved receipt.',
                security: authSecurity,
                responses: {
                    200: {
                        description:
                            'Saved reward receipt, replay indicator and physical gift status.',
                    },
                    400: { description: 'Invalid day or expected account.' },
                    401: { description: 'Authentication required.' },
                    403: { description: 'A registered account is required.' },
                    404: { description: 'Unknown or disabled campaign.' },
                    409: { description: 'Unavailable day or account changed.' },
                    503: {
                        description:
                            'A configured reward is temporarily unavailable.',
                    },
                },
            }),
            dependencies.authValidator(['user', 'admin']),
            zValidator('json', openDayRequest),
            async (context) => {
                const campaignId = context.req.param('campaignId');
                if (campaignId !== ADVENT_2026_CALENDAR_ID)
                    return context.json(campaignNotFound, 404);
                const { accountId, user } = context.get('authContext');
                const { day, expectedAccountId } = context.req.valid('json');
                if (expectedAccountId !== accountId)
                    return context.json(accountChanged, 409);
                if (user.isTemporary)
                    return context.json(registeredAccountRequired, 403);
                const campaign = context.get('adventCampaign');
                try {
                    const result = await dependencies.openAdventCampaignDay({
                        accountId,
                        campaignId,
                        day,
                        physicalGiftRequiredDays: {
                            year: ADVENT_2026_CAMPAIGN_YEAR,
                            totalDays: ADVENT_CAMPAIGN_DAYS,
                        },
                        firstDayTreeEntityId: adventTreeEntityId,
                        clock: dependencies.now,
                        resolveRewards: ({ now }) =>
                            resolveAdventCampaignRewards(campaign, day, now),
                    });
                    return context.json({
                        accountId,
                        receipt: result.receipt,
                        replayed: result.replayed,
                        finalReward: getAdventFinalRewardStatus(
                            dependencies.now(),
                            result.openedDays,
                            result.physicalGiftEarned,
                        ),
                    });
                } catch (error) {
                    if (error instanceof AdventDayUnavailableError)
                        return context.json(
                            {
                                code: 'ADVENT_DAY_UNAVAILABLE',
                                message: 'Ova nagrada danas nije dostupna.',
                            },
                            409,
                        );
                    if (
                        error instanceof AccountDeletionInProgressError ||
                        error instanceof AccountNotFoundError
                    ) {
                        return context.json(accountChanged, 409);
                    }
                    if (
                        error instanceof AdventCampaignInventoryUnavailableError
                    ) {
                        console.error('Advent campaign reward is unavailable', {
                            campaignId,
                            day,
                        });
                        return context.json(
                            {
                                code: 'ADVENT_REWARD_UNAVAILABLE',
                                message:
                                    'Nagrada je privremeno nedostupna. Pokušaj ponovno.',
                            },
                            503,
                        );
                    }
                    throw error;
                }
            },
        ),
    };
}

export default createOccasionsRoutes();
