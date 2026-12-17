import 'server-only';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { and, asc, between, count, desc, eq, lt, sql } from 'drizzle-orm';
import { publicReadCached } from '../cache/publicReadCache';
import { encodeRedisCacheValue } from '../cache/redisCacheCodec';
import {
    communityEditRequestChanges,
    communityEditRequests,
    users,
} from '../schema';
import { storage } from '../storage';
import { userAchievementCount } from './userAchievementProgress';

/*
 * Public read models over accepted community edits.
 *
 * Only requests in status `applied` count as contributions. The contributor
 * and summary reads name their columns and stay away from `submitter_message`:
 * WWW renders them while it builds, which can happen before the API build has
 * run the migration that adds that column.
 */

export type CommunityContributor = {
    userId: string;
    displayName: string | null;
    avatarUrl: string | null;
    lastAppliedAt: Date;
    editCount: number;
};

export type CommunityEntityContributors = {
    /** Whole entity, latest edit first, one row per user. */
    contributors: CommunityContributor[];
    /** Keyed by section key, latest edit first, one row per user. */
    sections: Record<string, CommunityContributor[]>;
    lastAppliedAt: Date | null;
};

export type CommunityContributionPage = {
    requestId: number;
    entityTypeName: string;
    entityId: number;
    publicPath: string;
    sectionKey: string | null;
    appliedAt: Date;
};

const defaultContributionPageLimit = 6;
const maxContributionPageLimit = 24;
const defaultSubmitterRequestLimit = 50;
const maxSubmitterRequestLimit = 101;
const defaultEditorLeaderboardLimit = 5;
const maxEditorLeaderboardLimit = 25;

/** When an accepted edit went live; older rows may lack `applied_at`. */
const contributionAppliedAt =
    sql<Date>`coalesce(${communityEditRequests.appliedAt}, ${communityEditRequests.reviewedAt}, ${communityEditRequests.createdAt})`.mapWith(
        communityEditRequests.createdAt,
    );
const contributionSection = sql<
    string | null
>`coalesce(${communityEditRequestChanges.sectionKey}, ${communityEditRequests.sectionKey})`;

function resolveAppliedAt(request: {
    appliedAt: Date | null;
    reviewedAt: Date | null;
    createdAt: Date;
}) {
    return request.appliedAt ?? request.reviewedAt ?? request.createdAt;
}

function clampLimit(value: number | undefined, fallback: number, max: number) {
    if (value === undefined || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.min(Math.max(Math.trunc(value), 0), max);
}

function addContribution(
    contributorsByUserId: Map<string, CommunityContributor>,
    request: ContributorRows[number],
) {
    const existing = contributorsByUserId.get(request.submitterUserId);
    if (existing) {
        // Requests arrive latest first, so the first one seen sets the date.
        existing.editCount += 1;
        return;
    }

    contributorsByUserId.set(request.submitterUserId, {
        userId: request.submitterUserId,
        displayName: safeUserDisplayName(request.displayName, '') || null,
        avatarUrl: request.avatarUrl,
        lastAppliedAt: request.appliedAt,
        editCount: 1,
    });
}

const contributorTables = [
    'community_edit_requests',
    'community_edit_request_changes',
    'users',
];
const maxContributorRows = 1024;
type ContributorIndex = Partial<Record<number, CommunityEntityContributors>>;

// One snapshot, including suggestions without changes. DISTINCT counts multiple
// changes to the same effective section of a request only once.
function contributorRows(first: number, last: number) {
    return storage()
        .selectDistinct({
            entityId: communityEditRequests.entityId,
            id: communityEditRequests.id,
            sectionKey: contributionSection,
            submitterUserId: communityEditRequests.submitterUserId,
            appliedAt: contributionAppliedAt,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
        })
        .from(communityEditRequests)
        .innerJoin(users, eq(users.id, communityEditRequests.submitterUserId))
        .leftJoin(
            communityEditRequestChanges,
            eq(communityEditRequestChanges.requestId, communityEditRequests.id),
        )
        .where(
            and(
                between(communityEditRequests.entityId, first, last),
                eq(communityEditRequests.status, 'applied'),
                eq(users.isTemporary, false),
            ),
        )
        .orderBy(desc(contributionAppliedAt), desc(communityEditRequests.id));
}

type ContributorRows = Awaited<ReturnType<typeof contributorRows>>;

function summarizeContributors(
    rows: ContributorRows,
): CommunityEntityContributors {
    const entityContributors = new Map<string, CommunityContributor>();
    const sectionContributors = new Map<
        string,
        Map<string, CommunityContributor>
    >();
    let previousRequestId: number | undefined;
    for (const row of rows) {
        // Sections of the same request are consecutive, even on a date tie.
        if (row.id !== previousRequestId) {
            addContribution(entityContributors, row);
            previousRequestId = row.id;
        }
        if (row.sectionKey) {
            const contributors =
                sectionContributors.get(row.sectionKey) ??
                new Map<string, CommunityContributor>();
            addContribution(contributors, row);
            sectionContributors.set(row.sectionKey, contributors);
        }
    }

    return {
        contributors: [...entityContributors.values()],
        sections: Object.fromEntries(
            [...sectionContributors].map(([sectionKey, contributors]) => [
                sectionKey,
                [...contributors.values()],
            ]),
        ),
        lastAppliedAt: rows[0]?.appliedAt ?? null,
    };
}

// A missing ID means no contributions only in a complete range. Cache a
// split marker instead of a partial result or an uncacheable large payload.
async function loadContributorRange(
    first: number,
    size: number,
): Promise<ContributorIndex | 'split'> {
    const rows = await contributorRows(first, first + size - 1).limit(
        maxContributorRows + 1,
    );
    if (rows.length > maxContributorRows) return 'split';

    const index: ContributorIndex = {};
    for (const [id, edits] of Map.groupBy(rows, (row) => row.entityId)) {
        index[id] = summarizeContributors(edits);
    }
    const { cacheValue } = encodeRedisCacheValue(index, {
        maxStoredBytes: 512 * 1024,
    });
    return cacheValue ? index : 'split';
}

async function loadSingleEntity(entityId: number) {
    return summarizeContributors(await contributorRows(entityId, entityId));
}

// This process only shares completion signals. Every reader still needs its
// own cache validation, including during pending writes or a Redis outage.
const pendingFills = new Map<string, Promise<void>>();

async function readContributorRange(entityId: number, size: number) {
    const first = Math.floor(entityId / size) * size;
    const key = `community-contributors:v2:${size}:${first}`;
    const load = () => loadContributorRange(first, size);
    const readOne = async () => ({
        [entityId]: await loadSingleEntity(entityId),
    });
    const read = () =>
        publicReadCached(key, load, contributorTables, undefined, readOne);

    // Register before probing. A concurrent miss can arrive after this
    // request has already filled Redis and released its completion signal.
    const pending = pendingFills.get(key);
    if (pending) {
        // Warm hits can finish immediately. A miss waits and probes again
        // because a write may have intervened. Undefined is never cached.
        const index = await publicReadCached<
            ContributorIndex | 'split' | undefined
        >(
            key,
            async () => {
                await pending;
                return undefined;
            },
            contributorTables,
            undefined,
            readOne,
        );
        return index ?? read();
    }

    const { promise, resolve } = Promise.withResolvers<void>();
    pendingFills.set(key, promise);
    try {
        return await read();
    } finally {
        pendingFills.delete(key);
        resolve();
    }
}

/**
 * Who improved a directory entity, for the whole page and per section.
 * Sparse ranges also cover untouched entities. Dense ranges narrow before
 * falling back to an exact read, which must never truncate a busy entity.
 */
export async function getCommunityEntityContributors(
    entityId: number,
): Promise<CommunityEntityContributors> {
    for (const size of [1024, 32]) {
        const index = await readContributorRange(entityId, size);
        if (index !== 'split') {
            return index[entityId] ?? summarizeContributors([]);
        }
    }
    return publicReadCached(
        `community-contributors:v2:entity:${entityId}`,
        () => loadSingleEntity(entityId),
        contributorTables,
    );
}

export function acceptedCommunityEditCountQuery(userId: string) {
    return storage()
        .select({ count: count() })
        .from(communityEditRequests)
        .where(
            and(
                eq(communityEditRequests.submitterUserId, userId),
                eq(communityEditRequests.status, 'applied'),
            ),
        );
}

/** How many of a user's suggestions were accepted and applied. */
export async function countAcceptedCommunityEditRequests(userId: string) {
    const [result] = await acceptedCommunityEditCountQuery(userId);
    return result?.count ?? 0;
}

/**
 * A user's accepted contributions: the total, and the pages they most
 * recently helped improve (one row per public path, latest first).
 */
export async function getCommunityContributionSummaryForUser(
    userId: string,
    options?: { pageLimit?: number },
): Promise<{ acceptedCount: number; pages: CommunityContributionPage[] }> {
    const acceptedCount = await countAcceptedCommunityEditRequests(userId);
    const pages = acceptedCount
        ? await getCommunityContributionPages(userId, options?.pageLimit)
        : [];
    return { acceptedCount, pages };
}

export async function getCommunityContributionPages(
    userId: string,
    limit?: number,
): Promise<CommunityContributionPage[]> {
    const pageLimit = clampLimit(
        limit,
        defaultContributionPageLimit,
        maxContributionPageLimit,
    );
    if (!pageLimit) return [];

    // Several edits often land on one page. Keep the latest accepted request
    // per public path in SQL, so the limit applies to distinct pages.
    const acceptedByUser = and(
        eq(communityEditRequests.submitterUserId, userId),
        eq(communityEditRequests.status, 'applied'),
    );
    const latestPerPath = storage()
        .selectDistinctOn([communityEditRequests.publicPath], {
            id: communityEditRequests.id,
            entityTypeName: communityEditRequests.entityTypeName,
            entityId: communityEditRequests.entityId,
            publicPath: communityEditRequests.publicPath,
            sectionKey: communityEditRequests.sectionKey,
            appliedAt: communityEditRequests.appliedAt,
            reviewedAt: communityEditRequests.reviewedAt,
            createdAt: communityEditRequests.createdAt,
        })
        .from(communityEditRequests)
        .where(acceptedByUser)
        .orderBy(
            communityEditRequests.publicPath,
            desc(contributionAppliedAt),
            desc(communityEditRequests.id),
        )
        .as('latest_per_path');
    const requests = await storage()
        .select()
        .from(latestPerPath)
        .orderBy(
            desc(
                sql`coalesce(${latestPerPath.appliedAt}, ${latestPerPath.reviewedAt}, ${latestPerPath.createdAt})`,
            ),
            desc(latestPerPath.id),
        )
        .limit(pageLimit);

    return requests.map((request) => ({
        requestId: request.id,
        entityTypeName: request.entityTypeName,
        entityId: request.entityId,
        publicPath: request.publicPath,
        sectionKey: request.sectionKey,
        appliedAt: resolveAppliedAt(request),
    }));
}

/**
 * Registered users ranked by accepted suggestions. Equal counts are ordered
 * by registration date, then ID, matching the achievement leaderboard.
 */
export function getCommunityEditorLeaderboard(
    limit = defaultEditorLeaderboardLimit,
) {
    const acceptedEditCount = count(communityEditRequests.id);
    return storage()
        .select({
            id: users.id,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            createdAt: users.createdAt,
            achievementCount: userAchievementCount(users.id).as(
                'achievement_count',
            ),
            acceptedEditCount: acceptedEditCount.as('accepted_edit_count'),
            lastAppliedAt: sql<Date>`max(${contributionAppliedAt})`
                .mapWith(communityEditRequests.createdAt)
                .as('last_applied_at'),
        })
        .from(communityEditRequests)
        .innerJoin(users, eq(users.id, communityEditRequests.submitterUserId))
        .where(
            and(
                eq(communityEditRequests.status, 'applied'),
                eq(users.isTemporary, false),
            ),
        )
        .groupBy(users.id)
        .orderBy(desc(acceptedEditCount), asc(users.createdAt), asc(users.id))
        .limit(
            clampLimit(
                limit,
                defaultEditorLeaderboardLimit,
                maxEditorLeaderboardLimit,
            ),
        );
}

/**
 * A submitter's own requests, newest first, in every status. Page through
 * older ones with `beforeId`.
 *
 * Carries the moderator's reply (`submitterMessage`) and never the internal
 * reviewer note, the reviewer's identity, or the submitter's e-mail.
 */
export function listCommunityEditRequestsForSubmitter(
    userId: string,
    options?: {
        limit?: number;
        /** Cursor: only requests older than this request ID. */
        beforeId?: number;
    },
) {
    return storage().query.communityEditRequests.findMany({
        columns: {
            id: true,
            status: true,
            entityTypeName: true,
            entityId: true,
            publicPath: true,
            sectionKey: true,
            // Entity suggestions keep their payload in the submitter note.
            submitterNote: true,
            submitterMessage: true,
            createdAt: true,
            reviewedAt: true,
            appliedAt: true,
        },
        where: and(
            eq(communityEditRequests.submitterUserId, userId),
            options?.beforeId === undefined
                ? undefined
                : lt(communityEditRequests.id, options.beforeId),
        ),
        with: {
            changes: {
                columns: {
                    fieldKey: true,
                    sectionKey: true,
                },
                orderBy: [asc(communityEditRequestChanges.id)],
            },
        },
        // Serial IDs follow creation order and give a stable cursor.
        orderBy: [desc(communityEditRequests.id)],
        limit: clampLimit(
            options?.limit,
            defaultSubmitterRequestLimit,
            maxSubmitterRequestLimit,
        ),
    });
}
