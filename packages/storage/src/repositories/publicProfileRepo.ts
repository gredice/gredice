import 'server-only';
import { getAchievementDefinition } from '@gredice/js/achievements';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { accountAchievements, accountUsers, users } from '../schema';
import { storage } from '../storage';
import {
    acceptedCommunityEditCountQuery,
    getCommunityContributionPages,
} from './communityEditContributionsRepo';
import { getPublicProfileGardens } from './gardensRepo';

export async function getPublicProfileData(userId: string) {
    // Choose the same first membership as getUser before joining achievements.
    // No login, preferences, billing details or achievement metadata are read.
    const primary = storage()
        .select({
            id: users.id,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            createdAt: users.createdAt,
            accountId: accountUsers.accountId,
            acceptedCount:
                sql<number>`(${acceptedCommunityEditCountQuery(userId)})`
                    .mapWith(Number)
                    .as('accepted_count'),
        })
        .from(users)
        .innerJoin(accountUsers, eq(accountUsers.userId, users.id))
        .where(eq(users.id, userId))
        .orderBy(asc(accountUsers.createdAt), asc(accountUsers.id))
        .limit(1)
        .as('primary_member');
    const rows = await storage()
        .select({
            member: {
                id: primary.id,
                displayName: primary.displayName,
                avatarUrl: primary.avatarUrl,
                createdAt: primary.createdAt,
                accountId: primary.accountId,
                acceptedCount: primary.acceptedCount,
            },
            achievement: {
                id: accountAchievements.id,
                key: accountAchievements.achievementKey,
                status: accountAchievements.status,
                rewardSunflowers: accountAchievements.rewardSunflowers,
                progressValue: accountAchievements.progressValue,
                threshold: accountAchievements.threshold,
                rewardGrantedAt: accountAchievements.rewardGrantedAt,
                createdAt: accountAchievements.createdAt,
                updatedAt: accountAchievements.updatedAt,
            },
        })
        .from(primary)
        .leftJoin(
            accountAchievements,
            eq(accountAchievements.accountId, primary.accountId),
        )
        .orderBy(desc(accountAchievements.earnedAt));
    const member = rows[0]?.member;
    if (!member?.accountId) return null;
    const { accountId, acceptedCount, ...user } = member;
    // Keep gardens separate to avoid multiplying every achievement by every garden.
    const [gardens, pages] = await Promise.all([
        getPublicProfileGardens(accountId),
        acceptedCount ? getCommunityContributionPages(userId) : [],
    ]);
    const achievements = rows
        .map(({ achievement }) => achievement)
        .filter((achievement) => achievement !== null)
        .map((achievement) => ({
            ...achievement,
            rewardGrantedAt: achievement.rewardGrantedAt?.toISOString() ?? null,
        }));
    const achievementCount = achievements.filter(
        ({ key, status }) =>
            status === 'approved' && getAchievementDefinition(key),
    ).length;
    return {
        user: { ...user, achievementCount },
        gardens,
        achievements,
        contributions: {
            acceptedCount,
            pages: pages.map((page) => ({
                entityId: page.entityId,
                entityTypeName: page.entityTypeName,
                publicPath: page.publicPath,
                sectionKey: page.sectionKey,
                appliedAt: page.appliedAt,
            })),
        },
    };
}
