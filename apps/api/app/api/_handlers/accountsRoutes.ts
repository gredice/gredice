import { tz } from '@date-fns/tz';
import { sendEmail } from '@gredice/email/acs';
import { resolvePreferredGarden } from '@gredice/js/gardenSelection';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    AccountDeletionRequiresReviewError,
    acceptAccountInvitation,
    accountHasActiveRaisedBed,
    cancelAccountInvitation,
    claimSunflowerDrop,
    claimTutorialChecklistTask,
    createAccountInvitation,
    deleteAccountWithDependencies,
    earnSunflowers,
    getAccount,
    getAccountAchievementActivity,
    getAccountAchievements,
    getAccountGardensMetadata,
    getAccountInvitationByToken,
    getAccountInvitations,
    getAccountReferralState,
    getAccountUsers,
    getAccountUsersPage,
    getGarden,
    getGardenBlocks,
    getOrCreateSunflowerDropSpawn,
    getPendingAccountInvitationsPage,
    getReferralAccountSummary,
    getSunflowers,
    getSunflowersHistory,
    getSunflowersHistoryPage,
    getTutorialChecklistState,
    getUser,
    getUserDefaultGarden,
    grediceCached,
    grediceCacheKeys,
    knownEventTypes,
    markTutorialChecklistTaskReady,
    REFERRAL_REWARD_AMOUNT,
    ReferralCodeAlreadyExistsError,
    ReferralCodeAlreadyUsedError,
    ReferralCodeInvalidError,
    ReferralCodeNotFoundError,
    ReferralCodeReciprocalUseError,
    ReferralCodeReservedError,
    ReferralCodeSelfUseError,
    redeemReferralCodeForAccount,
    SUNFLOWER_DROP_BLOCK_NAME,
    setReferralCodeForAccount,
    setUserDefaultGarden,
    TutorialChecklistTaskNotClaimableError,
    TutorialChecklistTaskNotFoundError,
    UserDefaultGardenNotAccessibleError,
    UserDefaultGardenSandboxError,
    updateAccountTimeZone,
    withSunflowerAccountTransaction,
} from '@gredice/storage';
import AccountDeleteConfirmationTemplate from '@gredice/transactional/emails/Account/delete-confirmation';
import { addDays, differenceInCalendarDays, startOfDay } from 'date-fns';
import { z } from 'zod';
import { accountAchievementsResponse } from '../../../lib/accounts/accountAchievementsResponse';
import { createJwt, verifyJwt } from '../../../lib/auth/auth';
import {
    accountCookieName,
    cookieDomain,
} from '../../../lib/auth/sessionConfig';
import { authSecurity } from '../../../lib/docs/security';
import { sendAccountInvitation } from '../../../lib/email/transactional';
import {
    getAuthorizedGardenScene,
    serializeGardenListItem,
} from '../../../lib/garden/gardenSceneDetails';
import { getSunflowerDropSpawnChance } from '../../../lib/garden/sunflowerDropChance';
import { isSunflowerDropWeatherEligible } from '../../../lib/garden/sunflowerDropWeather';
import { setCookie as setResponseCookie } from '../../../lib/http/apiCookies';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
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
import { queryBooleanSchema } from '../../../lib/http/queryBoolean';
import { getPostHogClient } from '../../../lib/posthog-server';
import {
    getSunflowerPackageCatalogPage,
    sunflowerPackageCatalogQuery,
    sunflowerPackageCatalogResponses,
} from '../../../lib/sunflowers/packageCatalog';
import { getBjelovarForecast } from '../../../lib/weather/forecast';
import { populateWeatherFromSymbol } from '../../../lib/weather/populateWeatherFromSymbol';
import { findClosestForecastEntry } from '../../../lib/weather/weatherNowContract';

const route = defineApiRoute<{ Variables: AuthVariables }>();

const dailyRewards = [5, 10, 15, 20, 25, 50];
const DAILY_REWARD_TIME_ZONE = 'Europe/Zagreb';
const GARDEN_APP_URL =
    process.env.GREDICE_GARDEN_APP_URL ?? 'https://vrt.gredice.com';

function rewardForDay(day: number) {
    return dailyRewards[Math.min(day, dailyRewards.length) - 1] ?? 0;
}

function getEmailDomain(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const [, domain] = normalizedEmail.split('@');
    return domain ?? 'unknown';
}

function getReferralLink(code: string) {
    const url = new URL(GARDEN_APP_URL);
    url.searchParams.set('ref', code);
    return url.toString();
}

async function getDailyRewardState(
    accountId: string,
    db?: Parameters<typeof getSunflowersHistory>[3],
) {
    const history = await getSunflowersHistory(accountId, 0, 10000, db);
    const toLocalTime = tz(DAILY_REWARD_TIME_ZONE);
    const dailyEvents = history
        .filter(
            (e) => typeof e.reason === 'string' && e.reason.startsWith('daily'),
        )
        .sort(
            (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
        );

    let lastDay = 0;
    let lastDate: Date | undefined;
    const streak: Array<{ day: number; amount: number; claimedAt: string }> =
        [];

    if (dailyEvents.length > 0) {
        const toLocalDay = (date: Date) => startOfDay(toLocalTime(date));
        const latest = dailyEvents[0];
        const latestReasonPart =
            typeof latest.reason === 'string'
                ? latest.reason.split(':')[1]
                : undefined;
        lastDay = Number(latestReasonPart ?? '1');
        lastDate = new Date(latest.createdAt);
        const latestLocalDay = toLocalDay(lastDate);
        const seenLocalDays = new Set<number>([latestLocalDay.getTime()]);
        streak.push({
            day: lastDay,
            amount: rewardForDay(lastDay),
            claimedAt: lastDate.toISOString(),
        });

        let expectedDay = lastDay - 1;
        let expectedLocalDay = addDays(latestLocalDay, -1);
        for (let i = 1; i < dailyEvents.length && expectedDay > 0; i++) {
            const ev = dailyEvents[i];
            const day = Number(
                (typeof ev.reason === 'string'
                    ? ev.reason.split(':')[1]
                    : undefined) ?? '1',
            );
            const date = new Date(ev.createdAt);
            const eventLocalDay = toLocalDay(date);

            const eventLocalTime = eventLocalDay.getTime();
            if (seenLocalDays.has(eventLocalTime)) {
                continue;
            }

            if (eventLocalTime !== expectedLocalDay.getTime()) {
                break;
            }

            streak.push({
                day,
                amount: rewardForDay(day),
                claimedAt: date.toISOString(),
            });
            seenLocalDays.add(eventLocalTime);
            expectedDay--;
            expectedLocalDay = addDays(expectedLocalDay, -1);
        }
        streak.sort((a, b) => a.day - b.day);
    }

    const now = new Date();
    const nowLocal = toLocalTime(now);
    let currentDay = 1;
    let canClaim = true;

    if (lastDate) {
        const lastLocal = toLocalTime(lastDate);
        const diffDays = differenceInCalendarDays(nowLocal, lastLocal);

        if (diffDays === 0) {
            currentDay = lastDay;
            canClaim = false;
        } else if (diffDays === 1) {
            currentDay = Math.min(lastDay + 1, 7);
            canClaim = true;
        } else {
            currentDay = 1;
            canClaim = true;
            lastDay = 0;
        }
    }

    // When user has reached day 7, ensure all days 1-6 are always marked as claimed
    // This handles the case where user continues claiming day 7 on subsequent days
    if (currentDay >= 7 && lastDay >= 7) {
        // Ensure days 1-6 are in the streak
        for (let day = 1; day <= 6; day++) {
            const existing = streak.find((s) => s.day === day);
            if (!existing) {
                streak.push({
                    day,
                    amount: rewardForDay(day),
                    claimedAt:
                        lastDate?.toISOString() ?? nowLocal.toISOString(),
                });
            }
        }
        streak.sort((a, b) => a.day - b.day);
    }

    const nextDay = Math.min(currentDay + 1, 7);
    const expiresLocalBase = lastDate ? toLocalTime(lastDate) : nowLocal;
    const expiresLocal = addDays(
        startOfDay(expiresLocalBase),
        lastDate ? 2 : 1,
    );
    const expiresAt = new Date(+expiresLocal);

    return {
        canClaim,
        current: { day: currentDay, amount: rewardForDay(currentDay) },
        next: { day: nextDay, amount: rewardForDay(nextDay) },
        streak,
        expiresAt: expiresAt.toISOString(),
    };
}

async function hasActiveRaisedBed(accountId: string) {
    return accountHasActiveRaisedBed(accountId);
}

async function getSunflowerDropWeather(now: Date) {
    const forecast = await grediceCached(
        grediceCacheKeys.forecastBjelovar,
        getBjelovarForecast,
        60 * 60,
    ).catch((error) => {
        console.warn('Sunflower drop weather unavailable', { error });
        return null;
    });
    const closestEntry = forecast
        ? findClosestForecastEntry(forecast, now.getTime())
        : null;
    if (!closestEntry) {
        return {
            sunny: false,
            symbol: null,
        };
    }

    const weather = populateWeatherFromSymbol(closestEntry.symbol);
    return {
        sunny: isSunflowerDropWeatherEligible({
            ...weather,
            rain: closestEntry.rain,
        }),
        symbol: closestEntry.symbol,
    };
}

function pickSunflowerBlock<T extends { id: string }>(blocks: T[]) {
    return blocks[Math.floor(Math.random() * blocks.length)] ?? null;
}

const app = {
    getCurrent: route(
        '/current',
        describeRoute({
            description: 'Get the current account',
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const dbAccount = await getAccount(accountId);
            if (!dbAccount) {
                return context.json(
                    {
                        error: 'Account not found',
                    },
                    404,
                );
            }
            return context.json({
                id: dbAccount?.id,
                timeZone: dbAccount?.timeZone,
                createdAt: dbAccount?.createdAt.toISOString(),
                updatedAt: dbAccount?.updatedAt.toISOString(),
            });
        },
    ),
    getCurrentUsers: route(
        '/current/users',
        describeRoute({
            description: 'Get users assigned to the current account',
            security: authSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: { id: { type: 'string' } },
            }),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const page = await getAccountUsersPage(
                accountId,
                context.req.valid('query'),
            );

            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map((accountUser) => ({
                    id: accountUser.user.id,
                    userName: accountUser.user.userName,
                    displayName: safeUserDisplayName(
                        accountUser.user.displayName ??
                            accountUser.user.userName,
                    ),
                    avatarUrl: accountUser.user.avatarUrl,
                    achievementCount: accountUser.user.achievementCount,
                    assignedAt: accountUser.createdAt.toISOString(),
                })),
            });
        },
    ),
    patchCurrent: route(
        '/current',
        describeRoute({
            description: 'Update the current account settings',
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const body = await context.req.json<{ timeZone?: string }>();

            if (body.timeZone !== undefined) {
                await updateAccountTimeZone(accountId, body.timeZone);
            }

            const dbAccount = await getAccount(accountId);
            if (!dbAccount) {
                return context.json(
                    {
                        error: 'Account not found',
                    },
                    404,
                );
            }
            return context.json({
                id: dbAccount?.id,
                timeZone: dbAccount?.timeZone,
                createdAt: dbAccount?.createdAt.toISOString(),
                updatedAt: dbAccount?.updatedAt.toISOString(),
            });
        },
    ),
    getCurrentTutorialChecklist: route(
        '/current/tutorial-checklist',
        describeRoute({
            description: 'Get the current account tutorial checklist',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            return context.json(
                await getTutorialChecklistState({ accountId, userId }),
            );
        },
    ),
    postCurrentTutorialChecklistByTaskKeyReady: route(
        '/current/tutorial-checklist/:taskKey/ready',
        describeRoute({
            description:
                'Mark a manual tutorial task ready for the current account and validate the bed and field when required.',
            security: authSecurity,
        }),
        zValidator(
            'param',
            z.object({
                taskKey: z.string().min(1),
            }),
        ),
        zValidator(
            'query',
            z.object({
                decision: z.enum(['water', 'wait']).optional(),
                gardenId: z.coerce.number().int().positive().optional(),
                raisedBedId: z.coerce.number().int().positive().optional(),
                positionIndex: z
                    .string()
                    .regex(/^\d+$/)
                    .transform(Number)
                    .pipe(z.number().int().nonnegative())
                    .optional(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            const { taskKey } = context.req.valid('param');
            const evidence = context.req.valid('query');

            try {
                return context.json(
                    await markTutorialChecklistTaskReady({
                        accountId,
                        evidence,
                        taskKey,
                        userId,
                    }),
                );
            } catch (error) {
                if (error instanceof TutorialChecklistTaskNotFoundError) {
                    return context.json({ error: 'Task not found' }, 404);
                }
                if (error instanceof TutorialChecklistTaskNotClaimableError) {
                    return context.json(
                        {
                            error: 'Task cannot be marked ready',
                            reason: error.reason,
                        },
                        409,
                    );
                }
                throw error;
            }
        },
    ),
    postCurrentTutorialChecklistByTaskKeyClaim: route(
        '/current/tutorial-checklist/:taskKey/claim',
        describeRoute({
            description: 'Claim a tutorial checklist task reward',
            security: authSecurity,
        }),
        zValidator(
            'param',
            z.object({
                taskKey: z.string().min(1),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            const { taskKey } = context.req.valid('param');

            try {
                return context.json(
                    await claimTutorialChecklistTask({
                        accountId,
                        taskKey,
                        userId,
                    }),
                );
            } catch (error) {
                if (error instanceof TutorialChecklistTaskNotFoundError) {
                    return context.json({ error: 'Task not found' }, 404);
                }
                if (error instanceof TutorialChecklistTaskNotClaimableError) {
                    return context.json(
                        {
                            error: 'Task is not claimable',
                            reason: error.reason,
                        },
                        409,
                    );
                }
                throw error;
            }
        },
    ),
    getCurrentReferrals: route(
        '/current/referrals',
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const referralState = await getAccountReferralState(accountId, {
                createDefaultCode: true,
            });
            if (!referralState.myCode) {
                return context.json(
                    { error: 'Kod preporuke nije dostupan' },
                    500,
                );
            }

            return context.json({
                ...referralState,
                rewardAmount: REFERRAL_REWARD_AMOUNT,
                referralLink: getReferralLink(referralState.myCode),
            });
        },
    ),
    postCurrentReferralsCode: route(
        '/current/referrals/code',
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const body = await context.req.json<{ code?: string }>();
            if (await hasActiveRaisedBed(accountId)) {
                return context.json(
                    { error: 'Kod se ne može mijenjati nakon aktivne gredice' },
                    400,
                );
            }

            try {
                const code = await setReferralCodeForAccount(
                    accountId,
                    body.code ?? '',
                    { source: 'user' },
                );
                return context.json({ code });
            } catch (error) {
                if (error instanceof ReferralCodeInvalidError) {
                    return context.json({ error: 'Neispravan kod' }, 400);
                }
                if (error instanceof ReferralCodeAlreadyExistsError) {
                    return context.json(
                        { error: 'Kod preporuke je već zauzet' },
                        409,
                    );
                }
                if (error instanceof ReferralCodeReservedError) {
                    return context.json(
                        {
                            error: 'Kod preporuke ne može biti dio ID-a računa',
                        },
                        400,
                    );
                }
                throw error;
            }
        },
    ),
    postCurrentReferralsUse: route(
        '/current/referrals/use',
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const body = await context.req.json<{ code?: string }>();

            try {
                const usedReferral = await redeemReferralCodeForAccount(
                    accountId,
                    body.code ?? '',
                );
                return context.json({
                    ok: true,
                    usedReferral: {
                        code: usedReferral.code,
                        account: await getReferralAccountSummary(
                            usedReferral.ownerAccountId,
                        ),
                    },
                    reward: usedReferral.reward,
                });
            } catch (error) {
                if (error instanceof ReferralCodeInvalidError) {
                    return context.json({ error: 'Neispravan kod' }, 400);
                }
                if (error instanceof ReferralCodeAlreadyUsedError) {
                    return context.json(
                        {
                            error: 'Nagrada za kod preporuke je već dodijeljena',
                        },
                        400,
                    );
                }
                if (error instanceof ReferralCodeNotFoundError) {
                    return context.json(
                        { error: 'Kod preporuke nije pronađen' },
                        400,
                    );
                }
                if (error instanceof ReferralCodeSelfUseError) {
                    return context.json(
                        {
                            error: 'Ne možeš iskoristiti vlastiti kod preporuke',
                        },
                        400,
                    );
                }
                if (error instanceof ReferralCodeReciprocalUseError) {
                    return context.json(
                        {
                            error: 'Ne možeš iskoristiti kod računa kojem si ti preporučitelj',
                        },
                        400,
                    );
                }
                throw error;
            }
        },
    ),
    getCurrentSunflowersPackages: route(
        '/current/sunflowers/packages',
        describeRoute({
            description:
                'List active sunflower packages with eligibility for the current account.',
            security: authSecurity,
            responses: sunflowerPackageCatalogResponses,
        }),
        zValidator('query', sunflowerPackageCatalogQuery),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const page = await getSunflowerPackageCatalogPage(
                'account-sunflower-packages',
                accountId,
                context.req.valid('query'),
            );
            return context.json(page);
        },
    ),
    getCurrentSunflowers: route(
        '/current/sunflowers',
        describeRoute({
            description:
                'Get the current sunflower balance and list account history, newest first.',
            security: authSecurity,
            responses: paginationResponse(
                {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        createdAt: { type: 'string', format: 'date-time' },
                        amount: { type: 'integer' },
                        reason: { type: 'string' },
                    },
                },
                { amount: { type: 'integer' } },
            ),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const [accountSunflowers, accountSunflowersHistory] =
                await Promise.all([
                    getSunflowers(accountId),
                    getSunflowersHistoryPage(
                        accountId,
                        context.req.valid('query'),
                    ),
                ]);
            return context.json({
                amount: accountSunflowers,
                nextCursor: accountSunflowersHistory.nextCursor,
                items: accountSunflowersHistory.items.map((event) => ({
                    id: event.id,
                    createdAt: event.createdAt.toISOString(),
                    amount:
                        event.type === knownEventTypes.accounts.spendSunflowers
                            ? -event.amount
                            : event.amount,
                    reason: event.reason,
                })),
            });
        },
    ),
    getCurrentSunflowersDropsGardensByGardenId: route(
        '/current/sunflowers/drops/gardens/:gardenId',
        describeRoute({
            description:
                'Try to issue a collectible sunflower drop for a sunny garden visit.',
            security: authSecurity,
        }),
        zValidator(
            'param',
            z.object({
                gardenId: z.string(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const gardenIdParam = context.req.valid('param').gardenId;
            if (!/^\d+$/.test(gardenIdParam)) {
                return context.json({ error: 'Invalid garden ID' }, 400);
            }
            const gardenId = Number.parseInt(gardenIdParam, 10);

            const [garden, gardenBlocks] = await Promise.all([
                getGarden(gardenId),
                getGardenBlocks(gardenId),
            ]);
            if (!garden || garden.accountId !== accountId) {
                return context.json({ error: 'Garden not found' }, 404);
            }

            if (garden.isSandbox) {
                return context.json({ spawn: null, reason: 'sandbox' });
            }

            const sunflowerBlocks = gardenBlocks.filter(
                (block) => block.name === SUNFLOWER_DROP_BLOCK_NAME,
            );
            const sourceBlock = pickSunflowerBlock(sunflowerBlocks);
            if (!sourceBlock) {
                return context.json({ spawn: null, reason: 'no_sunflower' });
            }

            const now = new Date();
            const weather = await getSunflowerDropWeather(now);
            if (!weather.sunny) {
                return context.json({
                    spawn: null,
                    reason: 'weather',
                    weather,
                });
            }

            const result = await getOrCreateSunflowerDropSpawn({
                accountId,
                allowCreate:
                    Math.random() <
                    getSunflowerDropSpawnChance(sunflowerBlocks.length),
                gardenId,
                now,
                sourceBlockId: sourceBlock.id,
            });

            return context.json({
                ...result,
                weather,
            });
        },
    ),
    postCurrentSunflowersDropsBySpawnIdClaim: route(
        '/current/sunflowers/drops/:spawnId/claim',
        describeRoute({
            description:
                'Claim a server-issued sunflower drop for the current account.',
            security: authSecurity,
        }),
        zValidator(
            'param',
            z.object({
                spawnId: z.uuid(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { spawnId } = context.req.valid('param');
            const result = await claimSunflowerDrop({ accountId, spawnId });
            if (result.status === 'claimed') {
                return context.json({
                    amount: result.amount,
                    status: result.status,
                });
            }

            const error = {
                error: result.reason,
                status: result.status,
            };

            if (result.reason === 'not_found') {
                return context.json(error, 404);
            }
            if (result.reason === 'expired') {
                return context.json(error, 410);
            }

            return context.json(error, 409);
        },
    ),
    getCurrentAchievements: route(
        '/current/achievements',
        describeRoute({
            description:
                'Get the current account awards and current verified activity for numeric achievement goals. Reading progress does not grant awards or rewards.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const [achievements, activity] = await Promise.all([
                getAccountAchievements(accountId),
                getAccountAchievementActivity(accountId),
            ]);
            return context.json(
                accountAchievementsResponse(accountId, achievements, activity),
            );
        },
    ),
    getCurrentSunflowersDaily: route(
        '/current/sunflowers/daily',
        describeRoute({
            description: 'Get daily sunflower reward status',
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const state = await getDailyRewardState(accountId);
            return context.json(state);
        },
    ),
    postCurrentSunflowersDaily: route(
        '/current/sunflowers/daily',
        describeRoute({
            description:
                'Claim today’s sunflower reward once for the current account and return the updated reward state.',
            security: authSecurity,
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const state = await withSunflowerAccountTransaction(
                accountId,
                async (transaction) => {
                    const reward = await getDailyRewardState(
                        accountId,
                        transaction,
                    );
                    if (!reward.canClaim) return reward;

                    await earnSunflowers(
                        accountId,
                        reward.current.amount,
                        `daily:${reward.current.day}`,
                        transaction,
                    );
                    return getDailyRewardState(accountId, transaction);
                },
            );
            return context.json(state);
        },
    ),
    getCurrentInvitations: route(
        '/current/invitations',
        describeRoute({
            description: 'Get pending invitations for the current account',
            security: authSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: { id: { type: 'integer' } },
            }),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const page = await getPendingAccountInvitationsPage(
                { accountId },
                context.req.valid('query'),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map((invitation) => ({
                    id: invitation.id,
                    email: invitation.email,
                    status: invitation.status,
                    invitedBy: {
                        id: invitation.invitedByUser.id,
                        displayName: safeUserDisplayName(
                            invitation.invitedByUser.displayName ??
                                invitation.invitedByUser.userName,
                        ),
                    },
                    expiresAt: invitation.expiresAt.toISOString(),
                    createdAt: invitation.createdAt.toISOString(),
                })),
            });
        },
    ),
    postCurrentInvitations: route(
        '/current/invitations',
        describeRoute({
            description: 'Send an invitation to join the current account',
        }),
        zValidator(
            'json',
            z.object({
                email: z.string().email(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId, userId } = context.get('authContext');
            const { email } = context.req.valid('json');

            // Check if user is already a member
            const existingUsers = await getAccountUsers(accountId);
            const alreadyMember = existingUsers.some(
                (u) => u.user.userName.toLowerCase() === email.toLowerCase(),
            );
            if (alreadyMember) {
                return context.json(
                    {
                        error: 'User is already a member of this account',
                        code: 'already_member',
                    },
                    400,
                );
            }

            // Check if there is already a pending invitation for this email
            const existingInvitations = await getAccountInvitations(accountId);
            const alreadyInvited = existingInvitations.some(
                (i) => i.email.toLowerCase() === email.toLowerCase(),
            );
            if (alreadyInvited) {
                return context.json(
                    {
                        error: 'An invitation has already been sent to this email',
                        code: 'already_invited',
                    },
                    400,
                );
            }

            const invitation = await createAccountInvitation(
                accountId,
                email,
                userId,
            );

            if (!invitation) {
                return context.json(
                    {
                        error: 'Failed to create invitation',
                        code: 'invitation_creation_failed',
                    },
                    500,
                );
            }

            // Get inviter info for the email
            const inviter = await getUser(userId);
            const inviterName = safeUserDisplayName(
                inviter?.displayName ?? inviter?.userName,
            );

            const acceptUrl = `https://vrt.gredice.com/pozivnica?token=${invitation.token}`;

            try {
                await sendAccountInvitation(email, {
                    email,
                    invitedByName: inviterName,
                    acceptUrl,
                });
            } catch {
                // Roll back the invitation so the user can retry
                await cancelAccountInvitation(invitation.id, accountId);
                return context.json(
                    {
                        error: 'Failed to send invitation email',
                        code: 'email_send_failed',
                    },
                    500,
                );
            }

            await (await getPostHogClient()).capture({
                distinctId: userId,
                event: 'account_invitation_sent',
                properties: {
                    account_id: accountId,
                    invitation_id: invitation.id,
                    invited_email_domain: getEmailDomain(email),
                },
            });

            return context.json(
                {
                    id: invitation.id,
                    email: invitation.email,
                    status: invitation.status,
                    expiresAt: invitation.expiresAt.toISOString(),
                    createdAt: invitation.createdAt.toISOString(),
                },
                201,
            );
        },
    ),
    deleteCurrentInvitationsByInvitationId: route(
        '/current/invitations/:invitationId',
        describeRoute({
            description: 'Cancel a pending invitation',
        }),
        zValidator(
            'param',
            z.object({
                invitationId: z.string(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { invitationId } = context.req.valid('param');
            const invitationIdNumber = Number.parseInt(invitationId, 10);
            if (Number.isNaN(invitationIdNumber)) {
                return context.json({ error: 'Invalid invitation ID' }, 400);
            }

            const result = await cancelAccountInvitation(
                invitationIdNumber,
                accountId,
            );
            if (!result) {
                return context.json({ error: 'Invitation not found' }, 404);
            }

            return context.json({ success: true });
        },
    ),
    postInvitationsAccept: route(
        '/invitations/accept',
        describeRoute({
            description: 'Accept an account invitation',
        }),
        zValidator(
            'json',
            z.object({
                token: z.string(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { userId } = context.get('authContext');
            const { token } = context.req.valid('json');

            // Verify the accepting user's email matches the invitation
            const invitation = await getAccountInvitationByToken(token);
            if (!invitation) {
                return context.json(
                    {
                        error: 'Invalid or expired invitation',
                        code: 'invalid_invitation',
                    },
                    400,
                );
            }

            const user = await getUser(userId);
            if (
                !user ||
                user.userName.toLowerCase() !== invitation.email.toLowerCase()
            ) {
                return context.json(
                    {
                        error: 'Invitation was sent to a different email address',
                        code: 'email_mismatch',
                    },
                    403,
                );
            }

            const result = await acceptAccountInvitation(token, userId);
            if (!result) {
                return context.json(
                    {
                        error: 'Invalid or expired invitation',
                        code: 'invalid_invitation',
                    },
                    400,
                );
            }

            // Switch the user to the invited account
            setResponseCookie(context, accountCookieName, result.accountId, {
                secure: true,
                httpOnly: true,
                sameSite: 'Lax',
                domain: cookieDomain,
                maxAge: 365 * 24 * 60 * 60, // 1 year
            });

            await (await getPostHogClient()).capture({
                distinctId: userId,
                event: 'account_invitation_accepted',
                properties: {
                    account_id: result.accountId,
                    invitation_id: invitation.id,
                    invited_by_user_id: invitation.invitedByUserId,
                },
            });

            return context.json({ success: true, accountId: result.accountId });
        },
    ),
    getInvitationsPending: route(
        '/invitations/pending',
        describeRoute({
            description:
                'Get pending invitations for the current user by email',
            security: authSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: { id: { type: 'integer' } },
            }),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { userId } = context.get('authContext');
            const user = await getUser(userId);
            if (!user) {
                return context.json({ error: 'User not found' }, 404);
            }

            const page = await getPendingAccountInvitationsPage(
                { email: user.userName },
                context.req.valid('query'),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map((invitation) => ({
                    id: invitation.id,
                    token: invitation.token,
                    invitedBy: {
                        id: invitation.invitedByUser.id,
                        displayName: safeUserDisplayName(
                            invitation.invitedByUser.displayName ??
                                invitation.invitedByUser.userName,
                        ),
                    },
                    expiresAt: invitation.expiresAt.toISOString(),
                    createdAt: invitation.createdAt.toISOString(),
                })),
            });
        },
    ),
    getGardens: route(
        '/gardens',
        describeRoute({
            description:
                'Get garden picker groups for every account the current user can access. With scene=true, a complete first page includes scene.currentAccountGardens and the selected current-account scene.garden. The garden is null when an account switch is required or no garden is available.',
            security: authSecurity,
            responses: paginationResponse(
                {
                    type: 'object',
                    properties: {
                        accountId: { type: 'string' },
                        name: { type: 'string' },
                        isCurrent: { type: 'boolean' },
                        gardens: { type: 'array', items: { type: 'object' } },
                    },
                },
                undefined,
                {
                    scene: {
                        type: 'object',
                        required: ['garden', 'currentAccountGardens'],
                        properties: {
                            garden: {
                                type: ['object', 'null'],
                                description:
                                    'The private garden detail returned by GET /gardens/{gardenId} for the current account.',
                            },
                            currentAccountGardens: {
                                type: 'array',
                                items: { type: 'object' },
                                description:
                                    'All current-account garden list items ordered by ID.',
                            },
                        },
                    },
                },
            ),
        }),
        authValidator(['user', 'admin']),
        zValidator(
            'query',
            z.object({
                ...paginationQuery(),
                scene: queryBooleanSchema
                    .optional()
                    .describe('Include startup data on a complete first page.'),
                gardenId: z.coerce
                    .number<string>()
                    .int()
                    .positive()
                    .optional()
                    .describe(
                        'Explicit garden selection for the startup scene.',
                    ),
            }),
        ),
        async (context) => {
            const {
                accountId: currentAccountId,
                user,
                userId,
            } = context.get('authContext');
            const { cursor, limit, scene, gardenId } =
                context.req.valid('query');
            const codec = cursorCodec(
                JSON.stringify(['account-gardens', userId, currentAccountId]),
                z.object({ otherAccount: z.boolean(), id: z.string() }),
            );
            const boundary =
                cursor === undefined ? undefined : codec.decode(cursor);
            const compare = (
                left: { otherAccount: boolean; id: string },
                right: { otherAccount: boolean; id: string },
            ) =>
                Number(left.otherAccount) - Number(right.otherAccount) ||
                left.id.localeCompare(right.id);
            const groups = [...new Set([currentAccountId, ...user.accountIds])]
                .map((id) => ({ id, otherAccount: id !== currentAccountId }))
                .filter((entry) => !boundary || compare(entry, boundary) > 0)
                .sort(compare);
            const page = cursorPage(groups, limit, codec.encode);
            const [currentUser, defaultGarden, accountRows] = await Promise.all(
                [
                    getUser(userId),
                    getUserDefaultGarden(userId),
                    Promise.all(
                        page.items.map(async ({ id: accountId }) => {
                            const [accountUsers, gardens] = await Promise.all([
                                getAccountUsers(accountId),
                                getAccountGardensMetadata(accountId),
                            ]);

                            return {
                                accountId,
                                accountEmail: accountUsers[0]?.user.userName,
                                gardens,
                            };
                        }),
                    ),
                ],
            );
            const items = accountRows.map(
                ({ accountId, accountEmail, gardens }) => ({
                    accountId,
                    name: `${accountEmail ?? currentUser?.userName ?? 'Gredice'} račun`,
                    isCurrent: accountId === currentAccountId,
                    gardens: gardens.map((garden) => ({
                        id: garden.id,
                        name: garden.name,
                        isDefault: garden.id === defaultGarden?.id,
                        isSandbox: garden.isSandbox,
                        createdAt: garden.createdAt,
                    })),
                }),
            );
            const includeScene =
                scene && cursor === undefined && page.nextCursor === null;
            if (includeScene)
                context.header('Cache-Control', 'private, no-store');
            const selected = includeScene
                ? resolvePreferredGarden(items, gardenId ?? null)
                : null;
            const currentGardens = accountRows.find(
                ({ accountId }) => accountId === currentAccountId,
            )?.gardens;
            return context.json({
                items,
                nextCursor: page.nextCursor,
                ...(includeScene && {
                    scene: {
                        garden: selected?.isCurrent
                            ? await getAuthorizedGardenScene(
                                  selected.garden.id,
                                  { accountId: currentAccountId },
                              )
                            : null,
                        currentAccountGardens: (currentGardens ?? [])
                            .toSorted((left, right) => left.id - right.id)
                            .map(serializeGardenListItem),
                    },
                }),
            });
        },
    ),
    putGardensDefault: route(
        '/gardens/default',
        describeRoute({
            description:
                'Set the real garden that opens by default for the current user.',
            security: authSecurity,
        }),
        zValidator(
            'json',
            z.object({
                gardenId: z.number().int().positive(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { userId } = context.get('authContext');
            const { gardenId } = context.req.valid('json');

            try {
                const garden = await setUserDefaultGarden({
                    gardenId,
                    userId,
                });
                return context.json({
                    accountId: garden.accountId,
                    gardenId: garden.id,
                });
            } catch (error) {
                if (error instanceof UserDefaultGardenSandboxError) {
                    return context.json(
                        { error: 'Sandbox gardens cannot be the default' },
                        400,
                    );
                }
                if (error instanceof UserDefaultGardenNotAccessibleError) {
                    return context.json({ error: 'Garden not found' }, 404);
                }
                throw error;
            }
        },
    ),
    postSwitch: route(
        '/switch',
        describeRoute({
            description: 'Switch the active account for the current user',
            security: authSecurity,
        }),
        zValidator(
            'json',
            z.object({
                accountId: z.string(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            const { user } = context.get('authContext');
            const { accountId } = context.req.valid('json');

            if (!user.accountIds.includes(accountId)) {
                return context.json(
                    { error: 'Account not found or not accessible' },
                    403,
                );
            }

            setResponseCookie(context, accountCookieName, accountId, {
                secure: true,
                httpOnly: true,
                sameSite: 'Lax',
                domain: cookieDomain,
                maxAge: 365 * 24 * 60 * 60,
            });

            return context.json({ success: true, accountId });
        },
    ),
    deleteRoot: route(
        '/',
        describeRoute({
            description: 'Deletes the account.',
        }),
        async (context) => {
            // TODO: Use zod
            const token = context.req.query('token');
            const hasDeletionToken =
                typeof token === 'string' && token.length > 0;
            console.info('Account deletion requested', {
                hasToken: hasDeletionToken,
            });
            let currentUserId: string | undefined;
            let requestedAccountId: string | undefined;
            try {
                const { result, error } = await verifyJwt(
                    typeof token === 'string' ? token : '',
                    {
                        expiry: '72h',
                    },
                );
                if (error || !result?.payload.sub) {
                    console.warn(
                        'Account deletion token verification returned error',
                        {
                            error,
                            hasToken: hasDeletionToken,
                        },
                    );
                    throw new Error('Invalid state token');
                }
                currentUserId = result.payload.sub;
                const accountIdClaim = result.payload.accountId;
                requestedAccountId =
                    typeof accountIdClaim === 'string'
                        ? accountIdClaim
                        : undefined;
            } catch (error) {
                console.warn('Account deletion token verification failed', {
                    error,
                    hasToken: hasDeletionToken,
                });
                return context.json({ error: 'Invalid or expired link.' }, 400);
            }

            try {
                const user = await getUser(currentUserId);
                const accountIds =
                    user?.accounts?.map((a) => a.accountId) ?? [];
                const accountId =
                    requestedAccountId &&
                    accountIds.includes(requestedAccountId)
                        ? requestedAccountId
                        : undefined;
                if (!accountId) {
                    return context.json(
                        { error: 'Invalid or expired link.' },
                        400,
                    );
                }

                // TODO: Move check to delete function (repo)
                // Check preconditions again
                const users = await getAccountUsers(accountId);
                if (users?.length !== 1) {
                    return context.json(
                        { error: 'Account must have exactly one user.' },
                        400,
                    );
                }

                await deleteAccountWithDependencies(accountId, currentUserId);

                return context.json({
                    success: true,
                    message: 'Account deleted successfully.',
                });
            } catch (error) {
                if (error instanceof AccountDeletionRequiresReviewError) {
                    return context.json({ error: error.message }, 409);
                }
                console.error('Account deletion failed', {
                    accountId: requestedAccountId,
                    error,
                    userId: currentUserId,
                });
                return context.json({ error: 'Invalid or expired link.' }, 500);
            }
        },
    ),
    postDeleteRequest: route(
        '/delete-request',
        describeRoute({
            description:
                'Requests account deletion by sending a confirmation email.',
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            const { user, accountId } = context.get('authContext');
            const accountUsers = await getAccountUsers(accountId);
            if (accountUsers.length !== 1) {
                return context.json(
                    { error: 'Račun mora imati točno jednog korisnika.' },
                    400,
                );
            }

            const accountUser = accountUsers[0];
            if (!accountUser || accountUser.userId !== user.id) {
                return context.json(
                    { error: 'Račun mora imati točno jednog korisnika.' },
                    400,
                );
            }
            const token = await createJwt(
                {
                    sub: user.id,
                    accountId,
                },
                '72h',
            );
            const confirmLink = `https://vrt.gredice.com/racun/brisanje?token=${token}`;
            const email = accountUser.user.userName;
            await sendEmail({
                from: 'suncokret@obavijesti.gredice.com',
                to: email,
                subject: 'Gredice - potvrda brisanja računa',
                template: AccountDeleteConfirmationTemplate({
                    confirmLink,
                    email,
                }),
                templateName: 'account-delete-confirmation',
                messageType: 'account',
                metadata: { accountId },
            });
            return context.json({
                success: true,
            });
        },
    ),
};

export default app;
