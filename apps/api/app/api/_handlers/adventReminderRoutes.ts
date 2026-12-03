import {
    AccountDeletionInProgressError,
    AccountNotFoundError,
    adventReminderSettingsSchema,
    getAdventReminderSettings,
    hasAdventReminderPushDevice,
    saveAdventReminderSettings,
} from '@gredice/storage';
import { z } from 'zod';
import { authSecurity } from '../../../lib/docs/security';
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
    getAdventCampaignOverview,
    getEnabledAdventCampaign,
} from '../../../lib/occasions/adventCampaign';

const route = defineApiRoute<{ Variables: AuthVariables }>();

const expectedAccount = z.strictObject({ expectedAccountId: z.uuid() });
const updateSchema = expectedAccount.extend({
    settings: adventReminderSettingsSchema,
});
const accountChanged = { code: 'ADVENT_ACCOUNT_CHANGED' };
const reminderUnavailable = { code: 'ADVENT_CAMPAIGN_NOT_FOUND' };
const registeredAccountRequired = {
    code: 'ADVENT_REGISTERED_ACCOUNT_REQUIRED',
};
const defaults = {
    authValidator,
    getCampaign: getEnabledAdventCampaign,
    getSettings: getAdventReminderSettings,
    hasPush: hasAdventReminderPushDevice,
    saveSettings: saveAdventReminderSettings,
    clock: () => new Date(),
};

export function createAdventReminderRoutes(deps = defaults) {
    const privateResponses: MiddlewareHandler<{
        Variables: AuthVariables;
    }> = async (context, next) => {
        context.header('Cache-Control', 'private, no-store');
        await next();
    };

    return {
        getByCampaignId: route(
            '/:campaignId',
            privateResponses,
            describeRoute({
                description:
                    'Get the selected account’s optional Advent reminder and your available browser-push channel.',
                security: authSecurity,
                responses: {
                    200: {
                        description:
                            'Current private reminder settings and channel availability.',
                    },
                    400: { description: 'Invalid expected account.' },
                    401: { description: 'Authentication required.' },
                    403: { description: 'A registered account is required.' },
                    404: { description: 'Unknown or disabled campaign.' },
                    409: { description: 'The current account changed.' },
                },
            }),
            deps.authValidator(['user', 'admin']),
            zValidator('query', expectedAccount),
            async (context) => {
                const { accountId, userId, user } = context.get('authContext');
                if (context.req.valid('query').expectedAccountId !== accountId)
                    return context.json(accountChanged, 409);
                if (user.isTemporary)
                    return context.json(registeredAccountRequired, 403);
                const campaign = deps.getCampaign();
                if (!campaign) return context.json(reminderUnavailable, 404);
                const overview = getAdventCampaignOverview(
                    campaign,
                    deps.clock(),
                );
                if (context.req.param('campaignId') !== overview.id)
                    return context.json(reminderUnavailable, 404);
                const [settings, pushAvailable] = await Promise.all([
                    deps.getSettings(accountId, overview.id),
                    deps.hasPush({ accountId, userId }),
                ]);
                return context.json({
                    settings,
                    pushAvailable,
                    canEnable:
                        overview.status === 'upcoming' ||
                        overview.today !== null,
                });
            },
        ),
        putByCampaignId: route(
            '/:campaignId',
            privateResponses,
            describeRoute({
                description:
                    'Save the selected account’s explicit Advent reminder opt-in or opt-out and local schedule.',
                security: authSecurity,
                responses: {
                    200: { description: 'Saved private reminder settings.' },
                    400: {
                        description:
                            'Invalid reminder settings, expected account or timezone.',
                    },
                    401: { description: 'Authentication required.' },
                    403: { description: 'A registered account is required.' },
                    404: { description: 'Unknown or disabled campaign.' },
                    409: {
                        description:
                            'Account changed, campaign ended or browser push is not available.',
                    },
                },
            }),
            deps.authValidator(['user', 'admin']),
            zValidator('json', updateSchema),
            async (context) => {
                const { accountId, userId, user } = context.get('authContext');
                const { expectedAccountId, settings } =
                    context.req.valid('json');
                if (expectedAccountId !== accountId)
                    return context.json(accountChanged, 409);
                if (user.isTemporary)
                    return context.json(registeredAccountRequired, 403);
                const campaign = deps.getCampaign();
                if (!campaign) return context.json(reminderUnavailable, 404);
                const now = deps.clock();
                const overview = getAdventCampaignOverview(campaign, now);
                if (context.req.param('campaignId') !== overview.id)
                    return context.json(reminderUnavailable, 404);
                if (
                    settings.enabled &&
                    overview.today === null &&
                    overview.status !== 'upcoming'
                )
                    return context.json(
                        { code: 'ADVENT_CAMPAIGN_CLOSED' },
                        409,
                    );
                try {
                    const result = await deps.saveSettings(
                        { accountId, userId, campaignId: overview.id },
                        settings,
                        now,
                    );
                    if (!result.ok)
                        return context.json(
                            { code: result.code },
                            result.code === 'ADVENT_REMINDER_PUSH_UNAVAILABLE'
                                ? 409
                                : 400,
                        );
                    return context.json({ settings: result.settings });
                } catch (error) {
                    if (
                        error instanceof AccountDeletionInProgressError ||
                        error instanceof AccountNotFoundError
                    ) {
                        return context.json(accountChanged, 409);
                    }
                    throw error;
                }
            },
        ),
    };
}

export default createAdventReminderRoutes();
