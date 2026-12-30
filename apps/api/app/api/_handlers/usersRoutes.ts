import { expectedUserIdHeader } from '@gredice/js/currentUser';
import { publicIdToUserId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    countRegisteredUsers,
    getCommunityEditorLeaderboard,
    getEntityDisplayLabels,
    getLastBirthdayRewardEvent,
    getPublicProfileData,
    getUser,
    getUserAchievementLeaderboard,
    getUserLoginMethodsPage,
    publicLeaderboardTables,
    publicProfileDataTables,
    publicProfileDataTtlSeconds,
    publicProfileLabelTables,
    publicReadCached,
    updateUser,
} from '@gredice/storage';
import { z } from 'zod';
import {
    type ProfileField,
    trackAuthEvent,
} from '../../../lib/auth/authAnalytics';
import { presentCommunityContributionPage } from '../../../lib/communityEdits/communityEditPresentation';
import { authSecurity, publicSecurity } from '../../../lib/docs/security';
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
import {
    type BirthdayRewardUser,
    grantBirthdayReward,
} from '../../../lib/users/birthdayRewards';
import {
    differenceInCalendarDays,
    getLastBirthdayOccurrence,
    isValidBirthday,
    MIN_BIRTH_YEAR,
    startOfUtcDay,
} from '../../../lib/users/birthdayUtils';
import { readProfileProjection } from '../../../lib/users/publicProfileCache';
import { publicProfileUser } from '../../../lib/users/publicProfileUser';

const route = defineApiRoute<{ Variables: AuthVariables }>({
    // Driver errors can include the bound profile or garden data.
    onError: (_error, path) => console.error('Users route failed', { path }),
});

const currentYear = new Date().getUTCFullYear();
const birthdaySchema = z
    .object({
        day: z.number().int().min(1).max(31),
        month: z.number().int().min(1).max(12),
        year: z
            .number()
            .int()
            .min(MIN_BIRTH_YEAR)
            .max(currentYear)
            .optional()
            .nullable(),
    })
    .strict();

function getUpdatedProfileFields(input: {
    dbUser: Awaited<ReturnType<typeof getUser>>;
    userInfo: {
        displayName?: string;
        avatarUrl?: string | null;
        birthday?: {
            day: number;
            month: number;
            year?: number | null;
        } | null;
        whatsNewLastSeenAt?: string | null;
        whatsNewPopupDisabled?: boolean;
    };
}) {
    const updatedFields: ProfileField[] = [];

    if (
        input.userInfo.displayName !== undefined &&
        input.userInfo.displayName !== input.dbUser?.displayName
    ) {
        updatedFields.push('display_name');
    }

    if (
        input.userInfo.avatarUrl !== undefined &&
        input.userInfo.avatarUrl !== input.dbUser?.avatarUrl
    ) {
        updatedFields.push('avatar_url');
    }

    if (Object.hasOwn(input.userInfo, 'birthday')) {
        const nextBirthday = input.userInfo.birthday;

        if (nextBirthday === undefined) {
            return updatedFields;
        }

        const birthdayChanged =
            nextBirthday === null ||
            !input.dbUser ||
            nextBirthday.day !== input.dbUser.birthdayDay ||
            nextBirthday.month !== input.dbUser.birthdayMonth ||
            (nextBirthday.year ?? null) !== (input.dbUser.birthdayYear ?? null);

        if (birthdayChanged) {
            updatedFields.push(
                nextBirthday === null ? 'birthday_cleared' : 'birthday',
            );
        }
    }

    return updatedFields;
}

const app = {
    getPublicLeaderboard: route(
        '/public/leaderboard',
        describeRoute({
            description:
                'Get the top 10 non-temporary users by approved achievements on their primary account. Equal scores use registration date, then user ID. Each achievement earns 100 XP. Only public profile fields are returned. `userCount` is the number of registered (non-temporary) users. `editors` lists the top 5 non-temporary users by accepted community content suggestions (`acceptedEditCount`), with the same tie-break.',
            security: publicSecurity,
        }),
        async (context) => {
            context.header('Cache-Control', 'no-store');
            return context.json(
                await publicReadCached(
                    'users:public-leaderboard:v1',
                    async () => {
                        const [users, userCount, editors] = await Promise.all([
                            getUserAchievementLeaderboard(),
                            countRegisteredUsers(),
                            getCommunityEditorLeaderboard(),
                        ]);
                        return {
                            items: users.map(publicProfileUser),
                            userCount,
                            editors: editors.map((editor) => ({
                                ...publicProfileUser(editor),
                                acceptedEditCount: editor.acceptedEditCount,
                            })),
                        };
                    },
                    publicLeaderboardTables,
                ),
            );
        },
    ),
    getPublicByPublicIdProfile: route(
        '/public/:publicId/profile',
        describeRoute({
            description:
                'Get a public user profile by public ID, excluding login names and email addresses. `contributions` counts the community content suggestions that were accepted and lists the pages most recently improved.',
            security: [{}, { bearerAuth: [] }, { cookieAuth: [] }],
        }),
        zValidator(
            'param',
            z.object({
                publicId: z.string(),
            }),
        ),
        async (context) => {
            context.header('Cache-Control', 'no-store');
            const { publicId } = context.req.valid('param');
            const userId = publicIdToUserId(publicId);
            if (!userId) {
                return context.json({ error: 'User not found' }, 404);
            }

            let source = 'hit';
            const profile = await readProfileProjection(
                `profile:v3:${userId}`,
                async () => {
                    source = 'origin';
                    const data = await getPublicProfileData(userId);
                    if (!data) return null;
                    return { ...data, user: publicProfileUser(data.user) };
                },
                publicProfileDataTables,
                publicProfileDataTtlSeconds,
            );

            // Keep the original page order. Only the label lookup is a set.
            const pages = profile?.contributions.pages ?? [];
            const ids = [...new Set(pages.map((page) => page.entityId))].sort(
                (a, b) => a - b,
            );
            const labels = ids.length
                ? await readProfileProjection(
                      `profile-labels:v1:${ids.join(',')}`,
                      async () => {
                          source = 'origin';
                          return (await getEntityDisplayLabels(ids)).map(
                              ({ id, label }) => ({ id, label }),
                          );
                      },
                      publicProfileLabelTables,
                  )
                : [];
            context.header('Server-Timing', `public-cache;desc="${source}"`, {
                append: true,
            });
            if (!profile) {
                return context.json({ error: 'User not found' }, 404);
            }
            const byId = new Map(labels.map(({ id, label }) => [id, label]));
            return context.json({
                ...profile,
                contributions: {
                    acceptedCount: profile.contributions.acceptedCount,
                    pages: pages.map((page) =>
                        presentCommunityContributionPage(page, byId),
                    ),
                },
            });
        },
    ),
    getCurrent: route(
        '/current',
        describeRoute({
            description: 'Get the current user.',
        }),
        authValidator(['user', 'admin']),
        async (context) => {
            context.header('Cache-Control', 'private, no-store');
            const { userId } = context.get('authContext');
            const dbUser = await getUser(userId);
            if (!dbUser) {
                return context.json(
                    { error: 'User not found' },
                    { status: 404 },
                );
            }

            const lastRewardEvent = await getLastBirthdayRewardEvent(userId);
            const birthdayLastRewardAt = lastRewardEvent
                ? new Date(lastRewardEvent.data.rewardDate)
                : null;

            return context.json({
                id: dbUser.id,
                userName: dbUser.userName,
                displayName: safeUserDisplayName(
                    dbUser.displayName ?? dbUser.userName,
                ),
                avatarUrl: dbUser.avatarUrl,
                achievementCount: dbUser.achievementCount,
                isTemporary: dbUser.isTemporary,
                birthday:
                    dbUser.birthdayMonth && dbUser.birthdayDay
                        ? {
                              day: dbUser.birthdayDay,
                              month: dbUser.birthdayMonth,
                              year: dbUser.birthdayYear ?? undefined,
                          }
                        : null,
                birthdayLastUpdatedAt: dbUser.birthdayLastUpdatedAt,
                birthdayLastRewardAt,
                whatsNewLastSeenAt: dbUser.whatsNewLastSeenAt,
                whatsNewPopupDisabled: dbUser.whatsNewPopupDisabled,
                createdAt: dbUser.createdAt,
            });
        },
    ),
    getByUserIdLogins: route(
        '/:userId/logins',
        describeRoute({
            description:
                'List your own login methods. Use "current" as userId with the X-Gredice-Expected-User-Id header to bind the request to your session without putting your ID in the URL.',
            security: authSecurity,
            responses: paginationResponse({
                type: 'object',
                required: ['id', 'provider', 'providerUserId', 'lastLogin'],
                properties: {
                    id: { type: 'integer' },
                    provider: { type: 'string' },
                    providerUserId: { type: 'string' },
                    lastLogin: {
                        type: ['string', 'null'],
                        format: 'date-time',
                    },
                },
            }),
        }),
        zValidator('query', z.object(paginationQuery())),
        zValidator(
            'param',
            z.object({
                userId: z.string(),
            }),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            context.header('Cache-Control', 'private, no-store');
            const { userId: requestedId } = context.req.valid('param');
            const { userId } = context.get('authContext');
            const expectedId =
                requestedId === 'current'
                    ? context.req.header(expectedUserIdHeader)
                    : requestedId;
            if (expectedId !== userId) {
                console.warn('Denied cross-user login methods request');
                return context.json(
                    { error: 'User not found' },
                    { status: 404 },
                );
            }

            const { cursor, limit } = context.req.valid('query');
            const codec = cursorCodec(
                `user-logins:${userId}`,
                z.number().int().positive(),
            );
            const logins = await getUserLoginMethodsPage(userId, {
                afterId: cursor ? codec.decode(cursor) : undefined,
                limit,
            });
            if (!logins) {
                return context.json(
                    { error: 'User not found' },
                    { status: 404 },
                );
            }

            const page = cursorPage(logins, limit, ({ id }) =>
                codec.encode(id),
            );
            return context.json({
                nextCursor: page.nextCursor,
                items: page.items.map((login) => ({
                    id: login.id,
                    provider: login.loginType,
                    providerUserId: login.loginId,
                    lastLogin: login.lastLogin,
                })),
            });
        },
    ),
    patchByUserId: route(
        '/:userId',
        describeRoute({
            description:
                'Update your own profile. Use "current" as userId with the X-Gredice-Expected-User-Id header to bind the request to your session without putting your ID in the URL. The sign-in email (userName) cannot be changed here.',
        }),
        zValidator(
            'param',
            z.object({
                userId: z.string(),
            }),
        ),
        zValidator(
            'json',
            z
                .object({
                    userName: z.string().optional(),
                    displayName: z.string().optional(),
                    avatarUrl: z.string().optional().nullable(),
                    birthday: z.union([birthdaySchema, z.null()]).optional(),
                    whatsNewLastSeenAt: z
                        .string()
                        .datetime()
                        .optional()
                        .nullable(),
                    whatsNewPopupDisabled: z.boolean().optional(),
                })
                .strict(),
        ),
        authValidator(['user', 'admin']),
        async (context) => {
            context.header('Cache-Control', 'private, no-store');
            const { userId: requestedId } = context.req.valid('param');
            const userInfo = context.req.valid('json');
            const { userId } = context.get('authContext');
            const expectedId =
                requestedId === 'current'
                    ? context.req.header(expectedUserIdHeader)
                    : requestedId;
            if (expectedId !== userId) {
                console.warn('Denied cross-user profile update request');
                return context.json(
                    { error: 'User not found' },
                    { status: 404 },
                );
            }

            const dbUser = await getUser(userId);
            if (!dbUser) {
                return context.json(
                    { error: 'User not found' },
                    { status: 404 },
                );
            }

            // Older clients may send the unchanged login alongside profile
            // fields. Never let a profile edit redirect account action emails.
            if (
                userInfo.userName !== undefined &&
                userInfo.userName !== dbUser.userName
            ) {
                return context.json(
                    {
                        error: 'Email adresu za prijavu nije moguće promijeniti u profilu.',
                    },
                    { status: 400 },
                );
            }

            const updatePayload: Record<string, unknown> = {};
            if (userInfo.displayName !== undefined) {
                updatePayload.displayName = userInfo.displayName;
            }
            if (userInfo.avatarUrl !== undefined) {
                updatePayload.avatarUrl = userInfo.avatarUrl;
            }
            if (userInfo.whatsNewLastSeenAt !== undefined) {
                updatePayload.whatsNewLastSeenAt = userInfo.whatsNewLastSeenAt
                    ? new Date(userInfo.whatsNewLastSeenAt)
                    : null;
            }
            if (userInfo.whatsNewPopupDisabled !== undefined) {
                updatePayload.whatsNewPopupDisabled =
                    userInfo.whatsNewPopupDisabled;
            }

            let rewardDate: Date | undefined;
            let rewardIsLate = false;

            if (Object.hasOwn(userInfo, 'birthday')) {
                if (userInfo.birthday === null) {
                    updatePayload.birthdayDay = null;
                    updatePayload.birthdayMonth = null;
                    updatePayload.birthdayYear = null;
                    updatePayload.birthdayLastUpdatedAt = new Date();
                } else if (userInfo.birthday) {
                    const birthday = userInfo.birthday;
                    if (!isValidBirthday(birthday)) {
                        return context.json(
                            { error: 'Neispravan datum rođendana.' },
                            { status: 400 },
                        );
                    }

                    const birthdayChanged =
                        birthday.day !== dbUser.birthdayDay ||
                        birthday.month !== dbUser.birthdayMonth ||
                        (birthday.year ?? null) !==
                            (dbUser.birthdayYear ?? null);

                    if (birthdayChanged) {
                        const now = new Date();
                        if (dbUser.birthdayLastUpdatedAt) {
                            const nextAllowedChange = new Date(
                                dbUser.birthdayLastUpdatedAt,
                            );
                            nextAllowedChange.setUTCFullYear(
                                nextAllowedChange.getUTCFullYear() + 1,
                            );
                            if (now < nextAllowedChange) {
                                return context.json(
                                    {
                                        error: 'Rođendan je moguće mijenjati jednom godišnje. Kontaktiraj podršku ako trebaš dodatnu pomoć.',
                                    },
                                    { status: 400 },
                                );
                            }
                        }

                        updatePayload.birthdayDay = birthday.day;
                        updatePayload.birthdayMonth = birthday.month;
                        updatePayload.birthdayYear = birthday.year ?? null;
                        updatePayload.birthdayLastUpdatedAt = now;

                        const lastOccurrence = getLastBirthdayOccurrence(
                            birthday.month,
                            birthday.day,
                            now,
                        );
                        const daysSinceBirthday = differenceInCalendarDays(
                            now,
                            lastOccurrence,
                        );
                        const lastRewardEvent =
                            await getLastBirthdayRewardEvent(userId);
                        const lastRewardAt = lastRewardEvent
                            ? new Date(lastRewardEvent.data.rewardDate)
                            : null;
                        const alreadyRewarded =
                            lastRewardAt && lastRewardAt >= lastOccurrence;

                        if (
                            daysSinceBirthday >= 0 &&
                            daysSinceBirthday <= 30 &&
                            !alreadyRewarded
                        ) {
                            rewardDate = startOfUtcDay(lastOccurrence);
                            rewardIsLate = daysSinceBirthday > 0;
                        }
                    }
                }
            }

            if (Object.keys(updatePayload).length > 0) {
                await updateUser({
                    id: userId,
                    ...updatePayload,
                });
            }

            // Grant reward if applicable (30 days window after birthday)
            let rewardResult: Awaited<
                ReturnType<typeof grantBirthdayReward>
            > | null = null;
            if (rewardDate) {
                const updatedUser: BirthdayRewardUser = {
                    ...dbUser,
                    birthdayDay: userInfo.birthday?.day ?? null,
                    birthdayMonth: userInfo.birthday?.month ?? null,
                    birthdayYear: userInfo.birthday?.year ?? null,
                };
                rewardResult = await grantBirthdayReward({
                    user: updatedUser,
                    rewardDate,
                    isLate: rewardIsLate,
                });
            }

            const updatedFields = getUpdatedProfileFields({
                dbUser,
                userInfo,
            });

            if (updatedFields.length > 0) {
                await trackAuthEvent({
                    event: 'user_profile_updated',
                    properties: {
                        updated_fields: updatedFields,
                        birthday_reward_granted: Boolean(
                            rewardResult?.rewarded,
                        ),
                        birthday_reward_late: rewardIsLate,
                    },
                });
            }

            return context.json({
                success: true,
                birthdayReward:
                    rewardResult?.rewarded && rewardDate
                        ? {
                              rewardedAt: rewardDate,
                              accountId: rewardResult.accountId,
                              late: rewardIsLate,
                          }
                        : null,
            });
        },
    ),
};

export default app;
