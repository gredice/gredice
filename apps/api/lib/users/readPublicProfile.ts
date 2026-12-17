import {
    getAccountAchievements,
    getCommunityContributionSummaryForUser,
    getEntityDisplayLabels,
    getPublicProfileGardens,
    getUser,
    publicProfileDataTables,
    publicProfileLabelTables,
    publicReadCached,
} from '@gredice/storage';
import { presentCommunityContributionPage } from '../communityEdits/communityEditPresentation';
import { publicProfileUser } from './publicProfileUser';

async function loadProfile(userId: string, deadline: number) {
    const dbUser = await getUser(userId);
    if (!dbUser) {
        return null;
    }

    if (performance.now() >= deadline) return;

    const primaryAccountId = dbUser.accounts[0]?.accountId;
    if (!primaryAccountId) {
        return null;
    }

    const [gardens, achievements, contributions] = await Promise.all([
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
            rewardGrantedAt: achievement.rewardGrantedAt?.toISOString() ?? null,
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
}

type Warmup = {
    deadline: number;
    acquired?: boolean;
    claim: () => Promise<boolean>;
};

// Both callers use the same projections, default TTL and fill fences. Only
// foreground requests may read through a paused or uncertain cache.
export async function readPublicProfile(userId: string, warm?: Warmup) {
    const deadline = warm?.deadline ?? Infinity;
    let source = 'hit';
    let cacheActive = true;
    async function cached<T>(
        key: string,
        read: () => Promise<T>,
        tables: readonly string[],
    ) {
        async function probe() {
            const lookup: NonNullable<Parameters<typeof publicReadCached>[5]> =
                {
                    outcome: 'fallback',
                };
            const result = await publicReadCached(
                key,
                async () => {
                    if (
                        warm &&
                        (!warm.acquired ||
                            lookup.outcome !== 'miss' ||
                            performance.now() >= deadline)
                    )
                        return;
                    source = 'origin';
                    return read();
                },
                tables,
                undefined,
                undefined,
                lookup,
            );
            return { outcome: lookup.outcome, result };
        }
        if (performance.now() >= deadline) return;
        let lookup = await probe();
        if (
            warm &&
            warm.acquired === undefined &&
            lookup.outcome === 'miss' &&
            performance.now() < deadline
        ) {
            // Recheck both witnesses after waiting for the lease. A live
            // request may already have filled the entry in the meantime.
            warm.acquired = await warm.claim();
            if (warm.acquired && performance.now() < deadline)
                lookup = await probe();
        }
        if (lookup.outcome === 'fallback') cacheActive = false;
        return lookup.result;
    }

    const profile = await cached(
        `profile:v3:${userId}`,
        () => loadProfile(userId, deadline),
        publicProfileDataTables,
    );
    if (!profile) return { source, cacheActive, profile };

    // Keep the original page order. Only the label lookup is a set.
    const pages = profile.contributions.pages;
    const ids = [...new Set(pages.map((page) => page.entityId))].sort(
        (a, b) => a - b,
    );
    const labels = ids.length
        ? await cached(
              `profile-labels:v1:${ids.join(',')}`,
              async () =>
                  (await getEntityDisplayLabels(ids)).map(({ id, label }) => ({
                      id,
                      label,
                  })),
              publicProfileLabelTables,
          )
        : [];
    if (!labels) return { source, cacheActive, profile: undefined };
    const byId = new Map(labels.map(({ id, label }) => [id, label]));
    return {
        source,
        cacheActive,
        profile: {
            ...profile,
            contributions: {
                acceptedCount: profile.contributions.acceptedCount,
                pages: pages.map((page) =>
                    presentCommunityContributionPage(page, byId),
                ),
            },
        },
    };
}
