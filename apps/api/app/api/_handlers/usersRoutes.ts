import { publicIdToUserId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    countRegisteredUsers,
    getAccountAchievements,
    getCommunityContributionSummaryForUser,
    getCommunityEditorLeaderboard,
    getEntityDisplayLabels,
    getLastBirthdayRewardEvent,
    getPublicProfileGardens,
    getUser,
    getUserAchievementLeaderboard,
    getUserLoginMethodsPage,
    publicProfileDataTables,
    publicProfileLabelTables,
    publicProfileTables,
    publicReadCached,
    updateUser,
} from '@gredice/storage';
import { z } from 'zod';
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
import { getPostHogClient } from '../../../lib/posthog-server';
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
import { publicProfileUser } from '../../../lib/users/publicProfileUser';

const route = defineApiRoute<{ Variables: AuthVariables }>();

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
        userName?: string;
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
    const updatedFields: string[] = [];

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

    if (
        input.userInfo.userName !== undefined &&
        input.userInfo.userName !== input.dbUser?.userName
    ) {
        updatedFields.push('user_name');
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
                    publicProfileTables,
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
            const profile = await publicReadCached(
                `profile:v3:${userId}`,
                async () => {
                    source = 'origin';
                    const dbUser = await getUser(userId);
                    if (!dbUser) {
                        return null;
                    }

                    const primaryAccountId = dbUser.accounts[0]?.accountId;
                    if (!primaryAccountId) {
                        return null;
                    }

                    const [gardens, achievements, contributions] =
                        await Promise.all([
                            getPublicProfileGardens(primaryAccountId),
                            getAccountAchievements(primaryAccountId),
                            getCommunityContributionSummaryForUser(userId),
                        ]);

                    return {
                        user: publicProfileUser(dbUser),
                        gardens,
                        achievements: achievements.map((achievement) => ({
                            id: achievement.id,
                            key: achievement.achievementKey,
                            status: achievement.status,
                            rewardSunflowers: achievement.rewardSunflowers,
                            progressValue: achievement.progressValue,
                            threshold: achievement.threshold,
                            rewardGrantedAt:
                                achievement.rewardGrantedAt?.toISOString() ??
                                null,
                            createdAt: achievement.createdAt,
                            updatedAt: achievement.updatedAt,
                        })),
                        contributions: {
                            acceptedCount: contributions.acceptedCount,
                            pages: contributions.pages.map((page) => ({
                                entityId: page.entityId,
                                entityTypeName: page.entityTypeName,
                                publicPath: page.publicPath,
                                sectionKey: page.sectionKey,
                                appliedAt: page.appliedAt,
                            })),
                        },
                    };
                },
                publicProfileDataTables,
            );

            // Keep the original page order. Only the label lookup is a set.
            const pages = profile?.contributions.pages ?? [];
            const ids = [...new Set(pages.map((page) => page.entityId))].sort(
                (a, b) => a - b,
            );
            const labels = ids.length
                ? await publicReadCached(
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
                'List login methods by ID. Only the current user can view their own login methods.',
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
            const { userId } = context.req.valid('param');
            const { userId: authUserId } = context.get('authContext');
            if (userId !== authUserId) {
                console.warn(
                    `User ${authUserId} tried to access login methods of user ${userId} without permission`,
                );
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
                'Update a user. Only the current user can update their own information. You can submit partial information to update only specific fields.',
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
            const { userId } = context.req.valid('param');
            const userInfo = context.req.valid('json');
            const { userId: authUserId } = context.get('authContext');
            if (userId !== authUserId) {
                console.warn(
                    `User ${authUserId} tried to update user ${userId} without permission`,
                );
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

            const updatePayload: Record<string, unknown> = {};
            if (userInfo.displayName !== undefined) {
                updatePayload.displayName = userInfo.displayName;
            }
            if (userInfo.avatarUrl !== undefined) {
                updatePayload.avatarUrl = userInfo.avatarUrl;
            }
            if (userInfo.userName !== undefined) {
                updatePayload.userName = userInfo.userName;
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
                await (await getPostHogClient()).capture({
                    distinctId: userId,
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
