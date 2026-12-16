import { assertGardenPackLifecycleAllowed } from './gardenPackPlacementRepo';
import 'server-only';
import { userIdToPublicId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { and, asc, count, desc, eq, gt, inArray, max, sql } from 'drizzle-orm';
import { alias, QueryBuilder } from 'drizzle-orm/pg-core';
import { v4 as uuidV4 } from 'uuid';
import { storage } from '..';
import {
    bustFeaturedPublicGardenCache,
    bustGrediceCached,
    grediceCached,
    grediceCacheKeys,
} from '../cache/grediceCached';
import {
    type PublicReadCacheObservation,
    publicReadCached,
} from '../cache/publicReadCache';
import { bustScheduleCache } from '../cache/scheduleCache';
import {
    accountUsers,
    gardenBlocks,
    gardenLikes,
    gardenPreviews,
    gardenStacks,
    gardens,
    type InsertGarden,
    raisedBedFields,
    raisedBedPlantings,
    raisedBeds,
    type SelectGardenLike,
    type UpdateGarden,
    type UpdateGardenBlock,
    type UpdateGardenStack,
    users,
} from '../schema';
import { createEvent, createEvents, knownEvents } from './eventsRepo';
import { getFarms } from './farmsRepo';
import {
    type GardenPreviewImage,
    getGardenPreviewsForGardenIds,
    removeGardenPreviewAndQueueBlobDeletionUsing,
    toGardenPreviewImages,
} from './gardenPreviewsRepo';
import {
    createRaisedBed,
    getGardenActivePlantCounts,
    getRaisedBeds,
    getRaisedBedsForGardens,
    type PublicGardenRaisedBed,
} from './raisedBedsRepo';
import { userAchievementCount } from './userAchievementProgress';

export * from './raisedBedDiaryRepo';
export * from './raisedBedFieldsRepo';
export * from './raisedBedsRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = TransactionClient | StorageClient;
type GardenPreviewRows = Awaited<
    ReturnType<typeof getGardenPreviewsForGardenIds>
>;

function gardenPreviewImagesByGardenId(previews: GardenPreviewRows) {
    const previewsByGardenId = new Map<number, GardenPreviewRows>();
    for (const preview of previews) {
        const gardenPreviews = previewsByGardenId.get(preview.gardenId) ?? [];
        gardenPreviews.push(preview);
        previewsByGardenId.set(preview.gardenId, gardenPreviews);
    }

    return new Map(
        [...previewsByGardenId].map(([gardenId, gardenPreviews]) => [
            gardenId,
            toGardenPreviewImages(gardenPreviews),
        ]),
    );
}

export class PublicGardenLikeTargetNotFoundError extends Error {
    constructor(gardenId: number) {
        super(`Public garden was not found: ${gardenId.toString()}`);
        this.name = 'PublicGardenLikeTargetNotFoundError';
    }
}

export class CannotLikeOwnGardenError extends Error {
    constructor(gardenId: number) {
        super(`Cannot like own garden: ${gardenId.toString()}`);
        this.name = 'CannotLikeOwnGardenError';
    }
}

export type GardenLikeState = {
    liked: boolean;
    likeCount: number;
};

export async function createGarden(
    garden: InsertGarden,
    db: DatabaseClient = storage(),
) {
    const createdGarden = (
        await db.insert(gardens).values(garden).returning({
            id: gardens.id,
            name: gardens.name,
            accountId: gardens.accountId,
        })
    )[0];
    if (!createdGarden) {
        throw new Error('Failed to create garden');
    }

    await createEvent(
        knownEvents.gardens.createdV1(createdGarden.id.toString(), {
            name: createdGarden.name,
            accountId: createdGarden.accountId,
        }),
        db,
    );
    await bustScheduleCache();

    return createdGarden.id;
}

type CreateDefaultGardenOptions = {
    accountId: string;
    name?: string;
};

export async function createDefaultGardenForAccount(
    { accountId, name }: CreateDefaultGardenOptions,
    db: DatabaseClient = storage(),
) {
    const farms = await getFarms(db);
    const farm = farms.find((f) => !f.isDeleted);
    if (!farm) {
        throw new Error('No farm found');
    }

    const trimmedName = name?.trim();
    const gardenId = await createGarden(
        {
            farmId: farm.id,
            accountId,
            name: trimmedName || 'Moj vrt',
        },
        db,
    );

    // Assign a 4x3 grass grid and one 1x2 raised bed near the center.
    // Grid: x = -1..2, y = -1..1
    // The raised bed is anchored at (0,0) and rotated across (1,0).
    // Starter blocks are free, so recycling them refunds nothing.
    for (let x = -1; x < 3; x++) {
        for (let y = -1; y < 2; y++) {
            // Create base block
            const blockId = await createGardenBlock(
                gardenId,
                'Block_Grass',
                null,
                db,
                { paidSunflowers: 0 },
            );

            // Create stack if not exists
            await createGardenStack(gardenId, { x, y }, db);

            const blockIds = [blockId];
            if (x === 0 && y === 0) {
                const raisedBedBlockId = await createGardenBlock(
                    gardenId,
                    'Raised_Bed',
                    null,
                    db,
                    { paidSunflowers: 0 },
                );
                await updateGardenBlock(
                    gardenId,
                    {
                        id: raisedBedBlockId,
                        rotation: 1,
                    },
                    db,
                );
                await createRaisedBed(
                    {
                        accountId,
                        gardenId,
                        blockId: raisedBedBlockId,
                        status: 'new',
                    },
                    db,
                );
                blockIds.push(raisedBedBlockId);
            }

            // Assign block to stack
            await updateGardenStack(gardenId, { x, y, blocks: blockIds }, db);
        }
    }

    return gardenId;
}

export {
    clearSandboxField,
    createSandboxGarden,
    type DeleteSandboxGardenCompletelyOptions,
    type DeleteSandboxGardenCompletelyResult,
    deleteSandboxGardenCompletely,
    getSandboxGardenDeletionCandidate,
    sowSandboxField,
} from './gardenSandboxRepo';

export async function getGardens() {
    return storage().query.gardens.findMany({
        orderBy: desc(gardens.createdAt),
    });
}

async function getPublicGardenMembersByAccountIds(accountIds: string[]) {
    const membersByAccountId = new Map<
        string,
        {
            publicId: string;
            avatarUrl: string | null;
            displayName: string;
            achievementCount: number;
        }[]
    >();
    if (accountIds.length === 0) {
        return membersByAccountId;
    }

    const memberships = await storage()
        .select({
            accountId: accountUsers.accountId,
            userId: users.id,
            avatarUrl: users.avatarUrl,
            achievementCount: userAchievementCount(users.id),
            displayName: users.displayName,
        })
        .from(accountUsers)
        .innerJoin(users, eq(accountUsers.userId, users.id))
        .where(
            and(
                inArray(accountUsers.accountId, [...new Set(accountIds)]),
                eq(users.isTemporary, false),
            ),
        )
        .orderBy(asc(accountUsers.createdAt), asc(accountUsers.id));

    for (const membership of memberships) {
        const members = membersByAccountId.get(membership.accountId) ?? [];
        const publicId = userIdToPublicId(membership.userId);
        if (members.some((member) => member.publicId === publicId)) {
            continue;
        }
        members.push({
            publicId,
            avatarUrl: membership.avatarUrl,
            achievementCount: membership.achievementCount,
            displayName: safeUserDisplayName(
                membership.displayName,
                'Korisnik Gredica',
            ),
        });
        membersByAccountId.set(membership.accountId, members);
    }
    return membersByAccountId;
}

// Only the lifecycle reducer consumes field events. Likes and profile/preview
// edits must not force another replay. Hard-deleting a user cascades to likes.
const publicGardenCountTables = [
    'gardens',
    'raised_beds',
    'raised_bed_fields',
    'events:garden',
];
const publicGardenCardTables = [
    'gardens',
    'accounts',
    'users',
    'account_users',
    'account_achievements',
    'garden_likes',
    'garden_previews',
];

const featuredLimit = 10;

function topPublicGardens<T extends { id: number; likeCount: number }>(
    candidates: T[],
    counts: Map<number, number>,
) {
    // Both sources already have PostgreSQL's exact updatedAt/id tie order.
    return candidates
        .toSorted(
            (left, right) =>
                right.likeCount - left.likeCount ||
                (counts.get(right.id) ?? 0) - (counts.get(left.id) ?? 0),
        )
        .slice(0, featuredLimit);
}

async function rankFeaturedPublicGardens(
    loadPlantCounts = getGardenActivePlantCounts,
) {
    const candidates = await storage()
        .select({
            id: gardens.id,
            likeCount: count(gardenLikes.id),
            updatedAt: gardens.updatedAt,
        })
        .from(gardens)
        .leftJoin(gardenLikes, eq(gardenLikes.gardenId, gardens.id))
        .where(and(eq(gardens.isDeleted, false), eq(gardens.isPublic, true)))
        .groupBy(gardens.id)
        .orderBy(
            desc(count(gardenLikes.id)),
            desc(gardens.updatedAt),
            asc(gardens.id),
        );

    // Only ties at or above the tenth garden's like count can enter the list.
    // Never limit before resolving those ties with the canonical plant count.
    const minimumLikes = candidates.at(featuredLimit - 1)?.likeCount ?? 0;
    const eligible = candidates.filter(
        (garden) => garden.likeCount >= minimumLikes,
    );
    const plantCounts = await loadPlantCounts(
        eligible.map((garden) => garden.id),
    );
    return topPublicGardens(eligible, plantCounts).map(({ id }) => ({ id }));
}

export async function getFeaturedPublicGardens() {
    return publicReadCached(
        'garden:featured-ids:v1',
        () => rankFeaturedPublicGardens(),
        [...publicGardenCountTables, 'users', 'garden_likes'],
    );
}

const featuredPublicGardenCacheTtl = 45 * 60;

async function getCachedPublicGardenActivePlantCounts(gardenIds: number[]) {
    // Persist only count pairs, not field/event graphs. A cold cache uses the
    // canonical reducer once; warm homepage reads never load field history.
    const pairs = await grediceCached(
        grediceCacheKeys.publicGardenActivePlantCounts,
        async () => {
            const publicGardens = await storage()
                .select({ id: gardens.id })
                .from(gardens)
                .where(
                    and(
                        eq(gardens.isDeleted, false),
                        eq(gardens.isPublic, true),
                    ),
                );
            return Array.from(
                await getGardenActivePlantCounts(
                    publicGardens.map(({ id }) => id),
                ),
            );
        },
        featuredPublicGardenCacheTtl,
    );
    const counts = new Map(pairs);
    return new Map(gardenIds.map((id) => [id, counts.get(id) ?? 0]));
}

/** Cached ranking/count read model with current public-only summary metadata. */
export async function getFeaturedPublicGardenSummaries() {
    const summaries = (ranked: { id: number }[]) =>
        getPublicGardenSummaries(ranked.map(({ id }) => id));
    return publicReadCached(
        'garden:featured-summaries:v1',
        async () => {
            // Keep the small homepage payload, but let its cold fill warm the
            // same public cards and counts used by directory and detail reads.
            const cards = await sharedPublicGardenCards();
            if (!cards) return summaries(await rankFeaturedPublicGardens());
            const counts = await readPublicGardenCounts(
                cards.map(({ id }) => id),
            );
            return topPublicGardens(cards, counts).map(
                ({ id, name, owner, previewImages }) => ({
                    garden: { id, name },
                    owner,
                    dayPreviewImageUrl: previewImages.day?.url ?? null,
                    nightPreviewImageUrl: previewImages.night?.url ?? null,
                }),
            );
        },
        [...publicGardenCountTables, ...publicGardenCardTables],
        undefined,
        async () =>
            summaries(
                await grediceCached(
                    grediceCacheKeys.featuredPublicGardenIds,
                    () =>
                        rankFeaturedPublicGardens(
                            getCachedPublicGardenActivePlantCounts,
                        ),
                    featuredPublicGardenCacheTtl,
                ),
            ),
    );
}

export async function getPublicGardenSummaries(gardenIds: number[]) {
    if (gardenIds.length === 0) return [];

    // A cold fill reads visibility, owner and previews in the same statement.
    // The outer Redis generation prevents publishing a raced or revoked fill.
    const owner = new QueryBuilder()
        .select({
            userId: users.id,
            avatarUrl: users.avatarUrl,
            achievementCount: userAchievementCount(users.id).as(
                'achievement_count',
            ),
            displayName: users.displayName,
        })
        .from(accountUsers)
        .innerJoin(users, eq(accountUsers.userId, users.id))
        .where(
            and(
                eq(accountUsers.accountId, gardens.accountId),
                eq(users.isTemporary, false),
            ),
        )
        .orderBy(asc(accountUsers.createdAt), asc(accountUsers.id))
        .limit(1)
        .as('featured_owner');
    const dayPreview = alias(gardenPreviews, 'featured_day_preview');
    const nightPreview = alias(gardenPreviews, 'featured_night_preview');
    const publicGardens = await storage()
        .select({
            id: gardens.id,
            name: gardens.name,
            userId: owner.userId,
            displayName: owner.displayName,
            avatarUrl: owner.avatarUrl,
            achievementCount: owner.achievementCount,
            dayPreviewImageUrl: dayPreview.imageUrl,
            nightPreviewImageUrl: nightPreview.imageUrl,
        })
        .from(gardens)
        .leftJoinLateral(owner, sql`true`)
        .leftJoin(
            dayPreview,
            and(
                eq(dayPreview.gardenId, gardens.id),
                eq(dayPreview.phase, 'day'),
            ),
        )
        .leftJoin(
            nightPreview,
            and(
                eq(nightPreview.gardenId, gardens.id),
                eq(nightPreview.phase, 'night'),
            ),
        )
        .where(
            and(
                inArray(gardens.id, gardenIds),
                eq(gardens.isDeleted, false),
                eq(gardens.isPublic, true),
            ),
        );
    const summaries = new Map(
        publicGardens.map((garden) => [
            garden.id,
            {
                garden: { id: garden.id, name: garden.name },
                owner: garden.userId
                    ? {
                          publicId: userIdToPublicId(garden.userId),
                          displayName: safeUserDisplayName(
                              garden.displayName,
                              'Korisnik Gredica',
                          ),
                          avatarUrl: garden.avatarUrl,
                          achievementCount: garden.achievementCount ?? 0,
                      }
                    : null,
                dayPreviewImageUrl: garden.dayPreviewImageUrl,
                nightPreviewImageUrl: garden.nightPreviewImageUrl,
            },
        ]),
    );
    return gardenIds.flatMap((id) => {
        const summary = summaries.get(id);
        return summary ? [summary] : [];
    });
}

type PublicGardenCursor = { id: number; sortAt: string };

type PublicGardenPage = {
    limit: number;
    cursor?: PublicGardenCursor;
    gardenId?: number;
};

function publicPreview(image: GardenPreviewImage | null) {
    if (!image) return null;
    const { url, width, height, capturedAt } = image;
    return { url, width, height, capturedAt };
}

async function loadPublicGardenRows(page?: PublicGardenPage) {
    const db = storage();
    const cursor = page?.cursor;
    const query = db
        .select({
            id: gardens.id,
            accountId: gardens.accountId,
            name: gardens.name,
            isSandbox: gardens.isSandbox,
            backgroundPalette: gardens.backgroundPalette,
            homeCamera: gardens.homeCamera,
            createdAt: gardens.createdAt,
            updatedAt: gardens.updatedAt,
            sortAt: sql<string>`to_char(${gardens.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
            likeCount: db.$count(
                gardenLikes,
                eq(gardenLikes.gardenId, gardens.id),
            ),
        })
        .from(gardens)
        .where(
            and(
                sql`${gardens.isPublic} and not ${gardens.isDeleted}`,
                page?.gardenId === undefined
                    ? undefined
                    : eq(gardens.id, page.gardenId),
                cursor
                    ? sql`${gardens.updatedAt} <= ${cursor.sortAt}::timestamp and
                          (${gardens.updatedAt} < ${cursor.sortAt}::timestamp or ${gardens.id} > ${cursor.id})`
                    : undefined,
            ),
        )
        .orderBy(desc(gardens.updatedAt), asc(gardens.id));
    return page ? query.limit(page.limit + 1) : query;
}

type PublicGardenRows = Awaited<ReturnType<typeof loadPublicGardenRows>>;

async function hydratePublicGardenCards(publicGardens: PublicGardenRows) {
    const [previews, membersByAccountId] = await Promise.all([
        getGardenPreviewsForGardenIds(publicGardens.map(({ id }) => id)),
        getPublicGardenMembersByAccountIds(
            publicGardens.map(({ accountId }) => accountId),
        ),
    ]);
    const previewsById = gardenPreviewImagesByGardenId(previews);

    return publicGardens.map(({ accountId, ...garden }) => {
        const images = previewsById.get(garden.id);
        const previewImages = {
            day: publicPreview(images?.day ?? null),
            night: publicPreview(images?.night ?? null),
        };
        const members = membersByAccountId.get(accountId) ?? [];
        return {
            ...garden,
            owner: members.at(0) ?? null,
            members,
            previewImage: previewImages.day,
            previewImages,
        };
    });
}

type PublicGardenCards = Awaited<ReturnType<typeof hydratePublicGardenCards>>;
const publicGardenIndexLimit = 512;

// Only a confirmed miss with both witnesses current justifies background
// work. Request reads retain their live and paused fallbacks.
function cachedGardenProjection<T>(
    key: string,
    read: () => Promise<T>,
    tables: string[],
    warmOnly: boolean,
    whilePaused = read,
) {
    if (!warmOnly)
        return publicReadCached(key, read, tables, undefined, whilePaused);
    const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
    return publicReadCached(
        key,
        async () => (lookup.outcome === 'miss' ? read() : undefined),
        tables,
        undefined,
        undefined,
        lookup,
    );
}

// A cold request for an unavailable garden must stop before loading members,
// previews or field history. Cache a bounded, public-only visibility check
// under the gardens revision, even if the caller requests arbitrary IDs.
async function publicGardenIds(warmOnly = false) {
    return cachedGardenProjection<number[] | false>(
        'garden:public-ids:v1',
        async () => {
            const rows = await storage()
                .select({ id: gardens.id })
                .from(gardens)
                .where(
                    and(
                        eq(gardens.isPublic, true),
                        eq(gardens.isDeleted, false),
                    ),
                )
                .limit(publicGardenIndexLimit + 1);
            return rows.length > publicGardenIndexLimit
                ? false
                : rows.map(({ id }) => id);
        },
        ['gardens'],
        warmOnly,
    );
}

// Only a complete collection can answer a lookup. false means use the
// existing exact query. undefined short-circuits a missing ID and is never
// stored under the shared card key.
async function sharedPublicGardenCards(gardenId?: number, warmOnly = false) {
    return cachedGardenProjection<PublicGardenCards | false | undefined>(
        'garden:public-card-index:v1',
        async () => {
            if (gardenId !== undefined) {
                const ids = await publicGardenIds();
                if (!ids) return false;
                if (!ids.includes(gardenId)) return undefined;
            }
            const rows = await loadPublicGardenRows({
                limit: publicGardenIndexLimit,
            });
            if (rows.length > publicGardenIndexLimit) return false;
            const cards = await hydratePublicGardenCards(rows);
            // Leave headroom for the date codec and Redis envelope.
            return Buffer.byteLength(JSON.stringify(cards)) <= 480 * 1024
                ? cards
                : false;
        },
        publicGardenCardTables,
        warmOnly,
        async () => false,
    );
}

function publicGardenPage(
    cards: PublicGardenCards,
    nextCursor: PublicGardenCursor | null,
) {
    return {
        items: cards.map(({ sortAt: _sortAt, ...card }) => card),
        nextCursor,
    };
}

async function loadPublicGardenPage(page?: PublicGardenPage) {
    const rows = await loadPublicGardenRows(page);
    const visible = page ? rows.slice(0, page.limit) : rows;
    const last = visible.at(-1);
    return publicGardenPage(
        await hydratePublicGardenCards(visible),
        page && rows.length > page.limit && last
            ? { id: last.id, sortAt: last.sortAt }
            : null,
    );
}

function getExactPublicGardenPage(page?: PublicGardenPage) {
    const single = page?.gardenId !== undefined && !page.cursor;
    const key = single
        ? `garden:public-card:v1:${page.gardenId}`
        : `garden:public-cards:v1:${JSON.stringify([page?.limit, page?.cursor?.sortAt, page?.cursor?.id, page?.gardenId])}`;
    return publicReadCached(
        key,
        () => loadPublicGardenPage(page),
        publicGardenCardTables,
        single ? 15 * 60 : undefined,
    );
}

async function getPublicGardenCards(page?: PublicGardenPage) {
    const cards = await sharedPublicGardenCards(page?.gardenId);
    if (cards === undefined)
        return { ...publicGardenPage([], null), countIds: [] };
    if (cards) {
        const { gardenId, cursor } = page ?? {};
        const matches =
            gardenId === undefined
                ? cards
                : cards.filter(({ id }) => id === gardenId);
        const offset = cursor
            ? matches.findIndex(
                  ({ id, sortAt }) =>
                      id === cursor.id && sortAt === cursor.sortAt,
              ) + 1
            : 0;
        // A cursor can outlive its boundary row. Keep SQL seek semantics
        // in that case, including timestamps with sub-millisecond precision.
        if (!cursor || offset > 0) {
            const items = page
                ? matches.slice(offset, offset + page.limit)
                : matches;
            const last = items.at(-1);
            return {
                ...publicGardenPage(
                    items,
                    last && offset + items.length < matches.length
                        ? { id: last.id, sortAt: last.sortAt }
                        : null,
                ),
                countIds: cards.map(({ id }) => id),
            };
        }
    }
    const exact = await getExactPublicGardenPage(page);
    return { ...exact, countIds: exact.items.map(({ id }) => id) };
}

export async function getPublicGardenCard(gardenId: number) {
    const page = await getPublicGardenCards({ gardenId, limit: 1 });
    return page.items[0] ?? null;
}

async function readPublicGardenCounts(
    ids: number[],
    mode: 'list' | 'detail' | 'warm' = 'detail',
) {
    if (!ids.length) return new Map<number, number>();
    const readCounts = async () =>
        Array.from(await getGardenActivePlantCounts(ids));
    // Bind count pairs to the exact visible set, independent of order. Never
    // use a count entry to decide whether a garden is public.
    const pairs = await cachedGardenProjection(
        `garden:public-counts:v1:${ids.toSorted((a, b) => a - b).join(',')}`,
        readCounts,
        publicGardenCountTables,
        mode === 'warm',
        // Keep the existing paused-list fallback. A single detail should
        // never rebuild the legacy count cache for every garden.
        mode === 'list'
            ? async () =>
                  Array.from(await getCachedPublicGardenActivePlantCounts(ids))
            : readCounts,
    );
    return new Map(pairs);
}

/** The featured summary can outlive any of these independently evicted entries. */
export async function warmPublicGardenCache() {
    // Check the cheap visibility bound first. Never fall through to exact
    // queries or load field history for an oversized card collection.
    const ids = await publicGardenIds(true);
    if (!ids) return;
    const cards = await sharedPublicGardenCards(undefined, true);
    if (!cards) return;
    await readPublicGardenCounts(
        cards.map(({ id }) => id),
        'warm',
    );
}

async function getPublicGardenList(input?: PublicGardenPage) {
    const page = await getPublicGardenCards(input);
    const counts = await readPublicGardenCounts(
        page.items.length ? page.countIds : [],
        input?.gardenId === undefined ? 'list' : 'detail',
    );
    return {
        items: page.items.map((garden) => ({
            ...garden,
            activePlantCount: counts.get(garden.id) ?? 0,
        })),
        nextCursor: page.nextCursor,
    };
}

export async function getPublicGardens() {
    return (await getPublicGardenList()).items;
}

export function getPublicGardensPage(input: PublicGardenPage) {
    return getPublicGardenList(input);
}

export type PublicGardenSitemapSource = {
    id: number;
    /** Most recent meaningful content change for the public garden page. */
    updatedAt: Date;
    blockCount: number;
    distinctBlockNameCount: number;
    activePlantingCount: number;
};

function latestDate(...values: Array<Date | null | undefined>) {
    return values.reduce<Date | null>((latest, value) => {
        if (!value) {
            return latest;
        }
        return !latest || value > latest ? value : latest;
    }, null);
}

async function loadPublicGardenSitemapSources(): Promise<
    PublicGardenSitemapSource[]
> {
    const publicGardens = await storage()
        .select({ id: gardens.id, updatedAt: gardens.updatedAt })
        .from(gardens)
        .where(and(eq(gardens.isDeleted, false), eq(gardens.isPublic, true)));

    const gardenIds = publicGardens.map((garden) => garden.id);
    if (gardenIds.length === 0) {
        return [];
    }

    // Visibility belongs in the counts, not in the timestamps. Removing a block
    // or a planting is itself a change to the page, and every soft delete
    // touches the row's `updated_at`, so filtering deleted rows out of
    // `max(updated_at)` would hide the removal and could move `lastmod`
    // backwards to the previous surviving row.
    const visibleBlock = eq(gardenBlocks.isDeleted, false);
    const activePlanting = and(
        eq(raisedBeds.isDeleted, false),
        eq(raisedBedPlantings.isDeleted, false),
        eq(raisedBedPlantings.isActive, true),
    );

    const [blockStats, stackStats, raisedBedStats, plantingStats] =
        await Promise.all([
            storage()
                .select({
                    gardenId: gardenBlocks.gardenId,
                    blockCount: sql<number>`count(*) filter (where ${visibleBlock})::int`,
                    distinctBlockNameCount: sql<number>`count(distinct ${gardenBlocks.name}) filter (where ${visibleBlock})::int`,
                    updatedAt: max(gardenBlocks.updatedAt),
                })
                .from(gardenBlocks)
                .where(inArray(gardenBlocks.gardenId, gardenIds))
                .groupBy(gardenBlocks.gardenId),
            // Moving a block writes only `garden_stacks.blocks`, so without this
            // the layout the public page renders could change without the page
            // reporting a new `lastmod`.
            storage()
                .select({
                    gardenId: gardenStacks.gardenId,
                    updatedAt: max(gardenStacks.updatedAt),
                })
                .from(gardenStacks)
                .where(inArray(gardenStacks.gardenId, gardenIds))
                .groupBy(gardenStacks.gardenId),
            // Soft-deleting a raised bed writes only `raised_beds`: the bed's
            // plantings leave `activePlantingCount` without their own row being
            // touched, and the bed's block is not touched either, so this is the
            // only table that records the change. It is queried on its own because
            // a bed that never had a planting is missing from the join below.
            storage()
                .select({
                    gardenId: raisedBeds.gardenId,
                    updatedAt: max(raisedBeds.updatedAt),
                })
                .from(raisedBeds)
                .where(inArray(raisedBeds.gardenId, gardenIds))
                .groupBy(raisedBeds.gardenId),
            storage()
                .select({
                    gardenId: raisedBeds.gardenId,
                    activePlantingCount: sql<number>`count(*) filter (where ${activePlanting})::int`,
                    updatedAt: max(raisedBedPlantings.updatedAt),
                })
                .from(raisedBedPlantings)
                .innerJoin(
                    raisedBeds,
                    eq(raisedBedPlantings.raisedBedId, raisedBeds.id),
                )
                .where(inArray(raisedBeds.gardenId, gardenIds))
                .groupBy(raisedBeds.gardenId),
        ]);

    const blockStatsByGardenId = new Map(
        blockStats.map((stats) => [stats.gardenId, stats]),
    );
    const stackStatsByGardenId = new Map(
        stackStats.map((stats) => [stats.gardenId, stats]),
    );
    const raisedBedStatsByGardenId = new Map<
        number,
        (typeof raisedBedStats)[number]
    >();
    for (const stats of raisedBedStats) {
        if (stats.gardenId !== null) {
            raisedBedStatsByGardenId.set(stats.gardenId, stats);
        }
    }
    const plantingStatsByGardenId = new Map<
        number,
        (typeof plantingStats)[number]
    >();
    for (const stats of plantingStats) {
        if (stats.gardenId !== null) {
            plantingStatsByGardenId.set(stats.gardenId, stats);
        }
    }

    return publicGardens.map((garden) => {
        const blocks = blockStatsByGardenId.get(garden.id);
        const stacks = stackStatsByGardenId.get(garden.id);
        const raisedBedsStats = raisedBedStatsByGardenId.get(garden.id);
        const plantings = plantingStatsByGardenId.get(garden.id);

        return {
            id: garden.id,
            updatedAt:
                latestDate(
                    garden.updatedAt,
                    blocks?.updatedAt,
                    stacks?.updatedAt,
                    raisedBedsStats?.updatedAt,
                    plantings?.updatedAt,
                ) ?? garden.updatedAt,
            blockCount: blocks?.blockCount ?? 0,
            distinctBlockNameCount: blocks?.distinctBlockNameCount ?? 0,
            activePlantingCount: plantings?.activePlantingCount ?? 0,
        };
    });
}

/**
 * Public garden records used to build the sitemap: the eligibility signals
 * (how much has actually been built) plus the last content update, so page
 * `lastmod` values describe the garden instead of the deployment time.
 *
 * Shared cache hits reuse the completed aggregates. Relevant writes fence
 * the entry before changes to publication or content become visible.
 */
export async function getPublicGardenSitemapSources() {
    return publicReadCached(
        'garden:public-sitemap:v1',
        loadPublicGardenSitemapSources,
        [
            'gardens',
            'garden_blocks',
            'garden_stacks',
            'raised_beds',
            'raised_bed_plantings',
        ],
    );
}

export async function getAccountGardensMetadata(accountId: string) {
    return storage().query.gardens.findMany({
        where: and(
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
    });
}

export function getAccountGardensMetadataPage(
    accountId: string,
    { afterId, limit }: { afterId?: number; limit: number },
) {
    return storage().query.gardens.findMany({
        where: and(
            eq(gardens.accountId, accountId),
            sql`not ${gardens.isDeleted}`,
            afterId === undefined ? undefined : gt(gardens.id, afterId),
        ),
        orderBy: asc(gardens.id),
        limit: limit + 1,
    });
}

export async function accountHasActiveRaisedBed(
    accountId: string,
    db: DatabaseClient = storage(),
) {
    const result = await db
        .select({ count: count() })
        .from(raisedBeds)
        .innerJoin(gardens, eq(raisedBeds.gardenId, gardens.id))
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isDeleted, false),
                eq(raisedBeds.status, 'active'),
                eq(raisedBeds.isDeleted, false),
            ),
        );

    return (result[0]?.count ?? 0) > 0;
}

export async function countActiveRaisedBedsForGarden(
    gardenId: number,
    db: DatabaseClient = storage(),
) {
    const result = await db
        .select({ count: count() })
        .from(raisedBeds)
        .innerJoin(gardens, eq(raisedBeds.gardenId, gardens.id))
        .where(
            and(
                eq(gardens.id, gardenId),
                eq(gardens.isDeleted, false),
                eq(raisedBeds.status, 'active'),
                eq(raisedBeds.isDeleted, false),
            ),
        );

    return result[0]?.count ?? 0;
}

/** Public profile cards do not need raised beds, blocks or operation history. */
export function getPublicProfileGardens(accountId: string) {
    const day = alias(gardenPreviews, 'profile_day_preview');
    const night = alias(gardenPreviews, 'profile_night_preview');
    return storage()
        .select({
            id: gardens.id,
            name: gardens.name,
            createdAt: gardens.createdAt,
            dayPreviewImageUrl: day.imageUrl,
            nightPreviewImageUrl: night.imageUrl,
        })
        .from(gardens)
        .leftJoin(day, and(eq(day.gardenId, gardens.id), eq(day.phase, 'day')))
        .leftJoin(
            night,
            and(eq(night.gardenId, gardens.id), eq(night.phase, 'night')),
        )
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isPublic, true),
                eq(gardens.isDeleted, false),
            ),
        )
        .orderBy(asc(gardens.id));
}

export async function getAccountGardens(
    accountId: string,
    filter?: {
        status?: string;
    },
) {
    const accountGardens = await storage().query.gardens.findMany({
        where: and(
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
    });
    const raisedBedsByGardenId = await getRaisedBedsForGardens(
        accountGardens.map((garden) => garden.id),
        filter,
    );
    // For each raised bed, fetch and attach fields with event-sourced info
    return accountGardens.map((garden) => ({
        ...garden,
        raisedBeds: raisedBedsByGardenId.get(garden.id) ?? [],
    }));
}

export async function getGarden(gardenId: number) {
    const [garden, raisedBeds, previews] = await Promise.all([
        storage().query.gardens.findFirst({
            where: and(eq(gardens.id, gardenId), eq(gardens.isDeleted, false)),
            with: {
                farm: true,
                stacks: {
                    where: eq(gardenStacks.isDeleted, false),
                },
            },
        }),
        getRaisedBeds(gardenId),
        getGardenPreviewsForGardenIds([gardenId]),
    ]);
    if (!garden) {
        return null;
    }
    const previewImages = toGardenPreviewImages(previews);

    // Attach raised beds with event-sourced info
    return {
        ...garden,
        previewImage: previewImages.day,
        previewImages,
        raisedBeds,
    };
}

export async function isGardenOwnedByAccount(
    gardenId: number,
    accountId: string,
) {
    const garden = await storage().query.gardens.findFirst({
        columns: { id: true },
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
    });
    return Boolean(garden);
}

export function getAccountGardenRaisedBedPlacement(
    accountId: string,
    gardenId: number,
) {
    return storage().query.gardens.findFirst({
        columns: { id: true, name: true },
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
        with: {
            raisedBeds: {
                columns: { id: true, blockId: true },
                where: eq(raisedBeds.isDeleted, false),
            },
            stacks: {
                columns: { blocks: true },
                where: eq(gardenStacks.isDeleted, false),
            },
        },
    });
}

export function getOwnedGardenRaisedBedsPage({
    accountId,
    afterId,
    gardenId,
    limit,
}: {
    accountId: string;
    afterId?: number;
    gardenId: number;
    limit: number;
}) {
    return storage().query.gardens.findFirst({
        columns: { id: true },
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
        with: {
            raisedBeds: {
                columns: {
                    id: true,
                    blockId: true,
                    orientation: true,
                    createdAt: true,
                    updatedAt: true,
                },
                where: and(
                    eq(raisedBeds.isDeleted, false),
                    afterId === undefined
                        ? undefined
                        : gt(raisedBeds.id, afterId),
                ),
                orderBy: asc(raisedBeds.id),
                limit: limit + 1,
            },
            stacks: {
                columns: { positionX: true, positionY: true, blocks: true },
                where: eq(gardenStacks.isDeleted, false),
            },
        },
    });
}

export function getOwnedGardenOperationTargets({
    accountId,
    gardenId,
}: {
    accountId: string;
    gardenId: number;
}) {
    return storage().query.gardens.findFirst({
        columns: { id: true },
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
        with: {
            raisedBeds: {
                columns: { id: true, name: true, status: true, blockId: true },
                where: eq(raisedBeds.isDeleted, false),
                with: {
                    fields: {
                        columns: { id: true, positionIndex: true },
                        where: eq(raisedBedFields.isDeleted, false),
                    },
                },
            },
        },
    });
}

export function getPublicGarden(gardenId: number) {
    return getPublicGardenWithRaisedBeds(gardenId, getRaisedBeds);
}

export function getPublicGardenSceneSource(gardenId: number) {
    return storage().query.gardens.findFirst({
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.isDeleted, false),
            eq(gardens.isPublic, true),
        ),
        with: {
            farm: true,
            stacks: {
                where: eq(gardenStacks.isDeleted, false),
            },
        },
    });
}

export async function getPublicGardenWithRaisedBeds<
    TRaisedBed extends PublicGardenRaisedBed,
>(
    gardenId: number,
    readRaisedBeds: (gardenId: number) => Promise<TRaisedBed[]>,
) {
    const garden = await getPublicGardenSceneSource(gardenId);
    if (!garden) return null;

    const [raisedBeds, previews, membersByAccountId] = await Promise.all([
        readRaisedBeds(gardenId),
        getGardenPreviewsForGardenIds([gardenId]),
        getPublicGardenMembersByAccountIds([garden.accountId]),
    ]);
    const previewImages = toGardenPreviewImages(previews);
    return {
        ...garden,
        members: membersByAccountId.get(garden.accountId) ?? [],
        previewImage: previewImages.day,
        previewImages,
        raisedBeds,
    };
}

export async function listUserGardenLikes({
    userId,
}: {
    userId: string;
}): Promise<SelectGardenLike[]> {
    return storage()
        .select({
            id: gardenLikes.id,
            userId: gardenLikes.userId,
            gardenId: gardenLikes.gardenId,
            createdAt: gardenLikes.createdAt,
            updatedAt: gardenLikes.updatedAt,
        })
        .from(gardenLikes)
        .innerJoin(gardens, eq(gardenLikes.gardenId, gardens.id))
        .where(
            and(
                eq(gardenLikes.userId, userId),
                eq(gardens.isDeleted, false),
                eq(gardens.isPublic, true),
            ),
        )
        .orderBy(
            desc(gardenLikes.updatedAt),
            desc(gardenLikes.createdAt),
            desc(gardenLikes.id),
        );
}

export async function getUserLikedGardenIds({
    gardenIds,
    userId,
}: {
    gardenIds?: number[];
    userId: string;
}) {
    const filters = [eq(gardenLikes.userId, userId)];
    if (gardenIds) {
        if (gardenIds.length === 0) {
            return new Set<number>();
        }
        filters.push(inArray(gardenLikes.gardenId, gardenIds));
    }

    const likes = await storage()
        .select({ gardenId: gardenLikes.gardenId })
        .from(gardenLikes)
        .innerJoin(gardens, eq(gardenLikes.gardenId, gardens.id))
        .where(
            and(
                ...filters,
                eq(gardens.isDeleted, false),
                eq(gardens.isPublic, true),
            ),
        );

    return new Set(likes.map((like) => like.gardenId));
}

export async function getUserLikedGardenIdsPage({
    afterId,
    limit,
    userId,
}: {
    afterId?: number;
    limit: number;
    userId: string;
}) {
    const rows = await storage()
        .select({ gardenId: gardenLikes.gardenId })
        .from(gardenLikes)
        .innerJoin(gardens, eq(gardenLikes.gardenId, gardens.id))
        .where(
            and(
                eq(gardenLikes.userId, userId),
                eq(gardens.isDeleted, false),
                eq(gardens.isPublic, true),
                afterId === undefined
                    ? undefined
                    : gt(gardenLikes.gardenId, afterId),
            ),
        )
        .orderBy(asc(gardenLikes.gardenId))
        .limit(limit + 1);
    return rows.map(({ gardenId }) => gardenId);
}

export async function getGardenLikeCounts(gardenIds: number[]) {
    if (gardenIds.length === 0) {
        return new Map<number, number>();
    }

    const rows = await storage()
        .select({
            gardenId: gardenLikes.gardenId,
            count: count(),
        })
        .from(gardenLikes)
        .innerJoin(gardens, eq(gardenLikes.gardenId, gardens.id))
        .where(
            and(
                inArray(gardenLikes.gardenId, gardenIds),
                eq(gardens.isDeleted, false),
                eq(gardens.isPublic, true),
            ),
        )
        .groupBy(gardenLikes.gardenId);

    return new Map(rows.map((row) => [row.gardenId, row.count]));
}

export async function setGardenLike({
    accountIds,
    gardenId,
    liked,
    userId,
}: {
    accountIds: string[];
    gardenId: number;
    liked: boolean;
    userId: string;
}): Promise<GardenLikeState> {
    const publicGarden = await storage().query.gardens.findFirst({
        where: and(
            eq(gardens.id, gardenId),
            eq(gardens.isDeleted, false),
            eq(gardens.isPublic, true),
        ),
    });

    if (!publicGarden) {
        throw new PublicGardenLikeTargetNotFoundError(gardenId);
    }

    if (accountIds.includes(publicGarden.accountId)) {
        throw new CannotLikeOwnGardenError(gardenId);
    }

    if (!liked) {
        await storage()
            .delete(gardenLikes)
            .where(
                and(
                    eq(gardenLikes.userId, userId),
                    eq(gardenLikes.gardenId, gardenId),
                ),
            );

        await bustGrediceCached(grediceCacheKeys.featuredPublicGardenIds);
        const likeCounts = await getGardenLikeCounts([gardenId]);
        return {
            liked: false,
            likeCount: likeCounts.get(gardenId) ?? 0,
        };
    }

    const now = new Date();
    await storage()
        .insert(gardenLikes)
        .values({
            gardenId,
            userId,
            updatedAt: now,
        })
        .onConflictDoUpdate({
            target: [gardenLikes.userId, gardenLikes.gardenId],
            set: {
                updatedAt: now,
            },
        });

    await bustGrediceCached(grediceCacheKeys.featuredPublicGardenIds);
    const likeCounts = await getGardenLikeCounts([gardenId]);
    return {
        liked: true,
        likeCount: likeCounts.get(gardenId) ?? 0,
    };
}

export async function updateGarden(garden: UpdateGarden) {
    await storage().transaction(async (tx) => {
        await tx.update(gardens).set(garden).where(eq(gardens.id, garden.id));

        if (garden.isPublic === false) {
            await removeGardenPreviewAndQueueBlobDeletionUsing(
                tx,
                garden.id,
                'garden_unpublished',
            );
        }
    });

    if (garden.name) {
        await createEvent(
            knownEvents.gardens.renamedV1(garden.id.toString(), {
                name: garden.name,
            }),
        );
    }
    await Promise.all([bustScheduleCache(), bustFeaturedPublicGardenCache()]);
}

export async function deleteGarden(gardenId: number) {
    await storage().transaction(async (tx) => {
        await assertGardenPackLifecycleAllowed({ gardenId }, tx);
        await tx
            .update(gardens)
            .set({ isDeleted: true })
            .where(eq(gardens.id, gardenId));
        await removeGardenPreviewAndQueueBlobDeletionUsing(
            tx,
            gardenId,
            'garden_deleted',
        );
    });
    await createEvent(knownEvents.gardens.deletedV1(gardenId.toString()));
    await bustScheduleCache();
}

export type SoftDeleteGardenResult =
    | 'deleted'
    | 'already-deleted'
    | 'not-found';

export async function getGardenDeletionTargetForUpdate(
    gardenId: number,
    db: TransactionClient,
) {
    return (
        (
            await db
                .select({
                    accountId: gardens.accountId,
                    id: gardens.id,
                    isDeleted: gardens.isDeleted,
                    isSandbox: gardens.isSandbox,
                })
                .from(gardens)
                .where(eq(gardens.id, gardenId))
                .for('update')
                .limit(1)
        )[0] ?? null
    );
}

/**
 * Soft-delete one garden and append its deletion event at most once. The
 * caller should already own the account-deletion and garden-placement locks;
 * the row lock keeps this helper safe when exercised directly in tests and
 * administrative workflows.
 */
export async function softDeleteGardenOnce(
    gardenId: number,
    db: TransactionClient,
): Promise<SoftDeleteGardenResult> {
    await assertGardenPackLifecycleAllowed({ gardenId }, db);
    const garden = (
        await db
            .select({ id: gardens.id, isDeleted: gardens.isDeleted })
            .from(gardens)
            .where(eq(gardens.id, gardenId))
            .for('update')
            .limit(1)
    )[0];
    if (!garden) {
        return 'not-found';
    }
    if (garden.isDeleted) {
        return 'already-deleted';
    }

    const [deletedGarden] = await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(and(eq(gardens.id, gardenId), eq(gardens.isDeleted, false)))
        .returning({ id: gardens.id });
    if (!deletedGarden) {
        throw new Error('Locked garden changed before deletion.');
    }

    await removeGardenPreviewAndQueueBlobDeletionUsing(
        db,
        gardenId,
        'garden_deleted',
    );
    await createEvent(knownEvents.gardens.deletedV1(gardenId.toString()), db);
    return 'deleted';
}

export async function deleteGardenIfNoActiveRaisedBeds(gardenId: number) {
    let deleted = false;
    const activeRaisedBedCount = await storage().transaction(async (tx) => {
        await assertGardenPackLifecycleAllowed({ gardenId }, tx);
        const activeCount = await countActiveRaisedBedsForGarden(gardenId, tx);
        if (activeCount > 0) {
            return activeCount;
        }

        const [updatedGarden] = await tx
            .update(gardens)
            .set({ isDeleted: true })
            .where(and(eq(gardens.id, gardenId), eq(gardens.isDeleted, false)))
            .returning({ id: gardens.id });

        if (updatedGarden) {
            deleted = true;
            await removeGardenPreviewAndQueueBlobDeletionUsing(
                tx,
                gardenId,
                'garden_deleted',
            );
            await createEvent(
                knownEvents.gardens.deletedV1(gardenId.toString()),
                tx,
            );
        } else {
            await removeGardenPreviewAndQueueBlobDeletionUsing(
                tx,
                gardenId,
                'garden_deleted',
            );
        }

        return 0;
    });

    if (deleted) {
        await bustScheduleCache();
    }

    return {
        activeRaisedBedCount,
        deleted,
    };
}

export async function getGardenBlocks(
    gardenId: number,
    db: DatabaseClient = storage(),
) {
    return db.query.gardenBlocks.findMany({
        where: and(
            eq(gardenBlocks.gardenId, gardenId),
            eq(gardenBlocks.isDeleted, false),
        ),
    });
}

export async function getGardenBoxBlocksForAccount(accountId: string) {
    return storage()
        .select({
            blockId: gardenBlocks.id,
            gardenId: gardenBlocks.gardenId,
            gardenName: gardens.name,
            createdAt: gardenBlocks.createdAt,
            updatedAt: gardenBlocks.updatedAt,
        })
        .from(gardenBlocks)
        .innerJoin(gardens, eq(gardenBlocks.gardenId, gardens.id))
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isDeleted, false),
                eq(gardenBlocks.name, 'GardenBox'),
                eq(gardenBlocks.isDeleted, false),
            ),
        )
        .orderBy(asc(gardens.createdAt), asc(gardenBlocks.createdAt));
}

export async function getGardenBlock(
    gardenId: number,
    blockId: string,
    db: DatabaseClient = storage(),
) {
    return (
        (await db.query.gardenBlocks.findFirst({
            where: and(
                eq(gardenBlocks.gardenId, gardenId),
                eq(gardenBlocks.id, blockId),
                eq(gardenBlocks.isDeleted, false),
            ),
        })) ?? null
    );
}

export async function getGardenBlockForUpdate(
    {
        blockId,
        gardenId,
        includeDeleted = false,
    }: {
        blockId: string;
        gardenId: number;
        includeDeleted?: boolean;
    },
    db: TransactionClient,
) {
    const conditions = [
        eq(gardenBlocks.gardenId, gardenId),
        eq(gardenBlocks.id, blockId),
    ];
    if (!includeDeleted) {
        conditions.push(eq(gardenBlocks.isDeleted, false));
    }

    return (
        (
            await db
                .select()
                .from(gardenBlocks)
                .where(and(...conditions))
                .for('update')
                .limit(1)
        )[0] ?? null
    );
}

const maximumGardenBlockPaidSunflowers = 2_147_483_647;

function assertGardenBlockPaidSunflowers(paidSunflowers: number | null) {
    if (
        paidSunflowers !== null &&
        (!Number.isSafeInteger(paidSunflowers) ||
            paidSunflowers < 0 ||
            paidSunflowers > maximumGardenBlockPaidSunflowers)
    ) {
        throw new RangeError(
            'Garden block paid sunflowers must be a non-negative 32-bit integer',
        );
    }
}

export type CreateGardenBlockOptions = Readonly<{
    /**
     * Sunflowers actually paid for the block, stored in
     * `garden_blocks.paid_sunflowers` and refunded when it is recycled. Pass
     * the debited price for purchases and 0 for free or sandbox blocks.
     * Omitting it stores NULL, which recycling treats as a legacy block.
     */
    paidSunflowers?: number | null;
    rotation?: number;
}>;

export type CreateGardenBlocksInput = Readonly<{
    name: string;
    /**
     * Sunflowers actually paid for this block (the per-block price, 0 for
     * sandbox or free blocks). Required so no paid path can skip it.
     */
    paidSunflowers: number;
    rotation?: number | null;
    variant?: number | null;
}>;

/**
 * Insert several blocks with one multi-row statement, then record one
 * `blockPlacedV2` event per block in input order (as `createGardenBlock`
 * does) with one more statement, so automations still see each placement.
 * Automation definitions are read once for the batch, so with no enabled
 * `garden.blockPlace` automation this is three statements for any number of
 * blocks. Returns the new block IDs in input order. Every block records the
 * sunflowers paid for it.
 */
export async function createGardenBlocks(
    gardenId: number,
    blocks: readonly CreateGardenBlocksInput[],
    db: DatabaseClient = storage(),
) {
    if (blocks.length === 0) {
        return [];
    }
    const rows = blocks.map((block) => {
        assertGardenBlockPaidSunflowers(block.paidSunflowers);
        return {
            id: uuidV4(),
            gardenId,
            name: block.name,
            paidSunflowers: block.paidSunflowers,
            rotation: block.rotation ?? null,
            variant: block.variant ?? null,
        };
    });

    await db.insert(gardenBlocks).values(rows);
    await createEvents(
        rows.map((row) =>
            knownEvents.gardens.blockPlacedV2(gardenId.toString(), {
                id: row.id,
                name: row.name,
                variant: row.variant,
            }),
        ),
        db,
    );

    return rows.map((row) => row.id);
}

export async function createGardenBlock(
    gardenId: number,
    blockName: string,
    variantOrDb: number | null | DatabaseClient = null,
    db: DatabaseClient = storage(),
    options: CreateGardenBlockOptions = {},
) {
    const blockId = uuidV4();
    const variant =
        typeof variantOrDb === 'number' || variantOrDb === null
            ? variantOrDb
            : null;
    const database =
        typeof variantOrDb === 'number' || variantOrDb === null
            ? db
            : variantOrDb;
    const paidSunflowers = options.paidSunflowers ?? null;
    assertGardenBlockPaidSunflowers(paidSunflowers);

    await Promise.all([
        database.insert(gardenBlocks).values({
            id: blockId,
            gardenId,
            name: blockName,
            paidSunflowers,
            rotation: options.rotation,
            variant,
        }),
        createEvent(
            knownEvents.gardens.blockPlacedV2(gardenId.toString(), {
                id: blockId,
                name: blockName,
                variant,
            }),
            database,
        ),
    ]);

    return blockId;
}

export async function updateGardenBlock(
    gardenId: number,
    { id, ...values }: UpdateGardenBlock,
    db: DatabaseClient = storage(),
) {
    if (values.variant !== undefined)
        await assertGardenPackLifecycleAllowed({ blockId: id }, db);
    const updatedBlocks = await db
        .update(gardenBlocks)
        .set({
            ...values,
        })
        .where(
            and(
                eq(gardenBlocks.gardenId, gardenId),
                eq(gardenBlocks.id, id),
                eq(gardenBlocks.isDeleted, false),
            ),
        )
        .returning({ id: gardenBlocks.id });

    return updatedBlocks.length > 0;
}

export async function deleteGardenBlock(
    gardenId: number,
    blockId: string,
    db: DatabaseClient = storage(),
) {
    await assertGardenPackLifecycleAllowed({ blockId }, db);
    await db
        .update(gardenBlocks)
        .set({ isDeleted: true })
        .where(
            and(
                eq(gardenBlocks.gardenId, gardenId),
                eq(gardenBlocks.id, blockId),
            ),
        );
    await createEvent(
        knownEvents.gardens.blockRemovedV1(gardenId.toString(), {
            id: blockId,
        }),
        db,
    );
}

export type SoftDeleteGardenBlockResult =
    | 'deleted'
    | 'already-deleted'
    | 'not-found';

/**
 * Soft-delete one locked garden block and append its removal event exactly
 * once. Retry callers can distinguish an already-applied deletion from a
 * block that never belonged to the requested garden.
 */
export async function softDeleteGardenBlockOnce(
    gardenId: number,
    blockId: string,
    db: TransactionClient,
): Promise<SoftDeleteGardenBlockResult> {
    await assertGardenPackLifecycleAllowed({ blockId }, db);
    const block = await getGardenBlockForUpdate(
        { blockId, gardenId, includeDeleted: true },
        db,
    );
    if (!block) {
        return 'not-found';
    }
    if (block.isDeleted) {
        return 'already-deleted';
    }

    const [deletedBlock] = await db
        .update(gardenBlocks)
        .set({ isDeleted: true })
        .where(
            and(
                eq(gardenBlocks.gardenId, gardenId),
                eq(gardenBlocks.id, blockId),
                eq(gardenBlocks.isDeleted, false),
            ),
        )
        .returning({ id: gardenBlocks.id });
    if (!deletedBlock) {
        throw new Error('Locked garden block changed before deletion.');
    }

    await createEvent(
        knownEvents.gardens.blockRemovedV1(gardenId.toString(), {
            id: blockId,
        }),
        db,
    );
    return 'deleted';
}

export async function getGardenStacks(
    gardenId: number,
    db: DatabaseClient = storage(),
) {
    return db.query.gardenStacks.findMany({
        where: and(
            eq(gardenStacks.gardenId, gardenId),
            eq(gardenStacks.isDeleted, false),
        ),
    });
}

export async function getGardenStack(
    gardenId: number,
    { x, y }: { x: number; y: number },
    db: DatabaseClient = storage(),
) {
    return (
        (await db.query.gardenStacks.findFirst({
            where: and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, x),
                eq(gardenStacks.positionY, y),
                eq(gardenStacks.isDeleted, false),
            ),
        })) ?? null
    );
}

export async function getGardenStackForUpdate(
    gardenId: number,
    { x, y }: { x: number; y: number },
    db: DatabaseClient,
) {
    const [stack] = await db
        .select()
        .from(gardenStacks)
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, x),
                eq(gardenStacks.positionY, y),
                eq(gardenStacks.isDeleted, false),
            ),
        )
        .for('update')
        .limit(1);

    return stack ?? null;
}

export async function createGardenStack(
    gardenId: number,
    { x, y }: { x: number; y: number },
    db: DatabaseClient = storage(),
) {
    // Check if an active (non-deleted) stack already exists at this location.
    const [{ count: existingStacksCount }] = await db
        .select({ count: count() })
        .from(gardenStacks)
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, x),
                eq(gardenStacks.positionY, y),
                eq(gardenStacks.isDeleted, false),
            ),
        );
    if (existingStacksCount > 0) {
        return false;
    }

    // If a soft-deleted stack exists at this position, reuse it instead of
    // inserting a new row. This keeps a single canonical row per (gardenId, x, y)
    // and prevents soft-deleted duplicates from accumulating over time.
    const reusableStack = await db.query.gardenStacks.findFirst({
        where: and(
            eq(gardenStacks.gardenId, gardenId),
            eq(gardenStacks.positionX, x),
            eq(gardenStacks.positionY, y),
            eq(gardenStacks.isDeleted, true),
        ),
        orderBy: desc(gardenStacks.id),
    });
    if (reusableStack) {
        await db
            .update(gardenStacks)
            .set({ isDeleted: false, blocks: [] })
            .where(eq(gardenStacks.id, reusableStack.id));
        return true;
    }

    await db
        .insert(gardenStacks)
        .values({ gardenId, positionX: x, positionY: y });
    return true;
}

export async function updateGardenStack(
    gardenId: number,
    stacks: Omit<UpdateGardenStack, 'id'> & { x: number; y: number },
    db: DatabaseClient = storage(),
) {
    const stackId = (
        await db.query.gardenStacks.findFirst({
            where: and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, stacks.x),
                eq(gardenStacks.positionY, stacks.y),
                eq(gardenStacks.isDeleted, false),
            ),
        })
    )?.id;
    if (!stackId) {
        console.warn('Garden stack not found', {
            gardenId,
            x: stacks.x,
            y: stacks.y,
        });
        throw new Error('Stack not found');
    }

    await db
        .update(gardenStacks)
        .set({
            blocks: stacks.blocks,
        })
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.id, stackId),
                eq(gardenStacks.isDeleted, false),
            ),
        );
}

export type AppendBlocksToGardenStacksInput = Readonly<{
    x: number;
    y: number;
    /**
     * The stack's complete block list after the append: its current blocks
     * followed by the new ones.
     */
    blocks: readonly string[];
}>;

export type AppendBlocksToGardenStacksResult = Readonly<{
    inserted: number;
    revived: number;
    updated: number;
}>;

function gardenStackPositionKey(x: number, y: number) {
    return `${x.toString()}|${y.toString()}`;
}

function gardenStackBlocksArraySql(blocks: readonly string[]) {
    return sql`array[${sql.join(
        blocks.map((blockId) => sql`${blockId}`),
        sql`, `,
    )}]::text[]`;
}

/**
 * Write the block lists of several stacks with three statements, however many
 * there are: one read of the active and soft-deleted stacks at the positions,
 * one `UPDATE … FROM (VALUES …)` for stacks that exist (reviving the newest
 * soft-deleted row where no active one exists, as `createGardenStack` does)
 * and one multi-row insert for positions without any row. Where legacy data
 * has two active stacks at one position, the oldest (lowest ID) is written,
 * matching the placement rules, which use the first stack.
 *
 * The caller must hold the garden placement lock and must already have
 * checked the current stacks; each entry carries the full new list.
 */
export async function appendBlocksToGardenStacks(
    gardenId: number,
    stacks: readonly AppendBlocksToGardenStacksInput[],
    db: DatabaseClient = storage(),
): Promise<AppendBlocksToGardenStacksResult> {
    if (!Number.isSafeInteger(gardenId) || gardenId <= 0) {
        throw new RangeError('Garden stack append requires a positive ID');
    }
    if (stacks.length === 0) {
        return { inserted: 0, revived: 0, updated: 0 };
    }
    const requestedPositions = new Set<string>();
    for (const stack of stacks) {
        if (!Number.isSafeInteger(stack.x) || !Number.isSafeInteger(stack.y)) {
            throw new RangeError('Garden stack positions must be integers');
        }
        const key = gardenStackPositionKey(stack.x, stack.y);
        if (requestedPositions.has(key)) {
            throw new RangeError('Garden stack positions must be unique');
        }
        requestedPositions.add(key);
    }

    const existingRows = await db
        .select({
            id: gardenStacks.id,
            isDeleted: gardenStacks.isDeleted,
            positionX: gardenStacks.positionX,
            positionY: gardenStacks.positionY,
        })
        .from(gardenStacks)
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                sql`(${gardenStacks.positionX}, ${gardenStacks.positionY}) in (${sql.join(
                    stacks.map(
                        (stack) =>
                            sql`(${stack.x}::integer, ${stack.y}::integer)`,
                    ),
                    sql`, `,
                )})`,
            ),
        );
    const activeByPosition = new Map<string, number>();
    const deletedByPosition = new Map<string, number>();
    for (const row of existingRows) {
        const key = gardenStackPositionKey(row.positionX, row.positionY);
        if (row.isDeleted) {
            const current = deletedByPosition.get(key);
            if (current === undefined || row.id > current) {
                deletedByPosition.set(key, row.id);
            }
        } else {
            const current = activeByPosition.get(key);
            if (current === undefined || row.id < current) {
                activeByPosition.set(key, row.id);
            }
        }
    }

    const targets: {
        id: number;
        wasDeleted: boolean;
        blocks: readonly string[];
    }[] = [];
    const inserts: {
        blocks: string[];
        gardenId: number;
        positionX: number;
        positionY: number;
    }[] = [];
    for (const stack of stacks) {
        const key = gardenStackPositionKey(stack.x, stack.y);
        const activeId = activeByPosition.get(key);
        const deletedId = deletedByPosition.get(key);
        if (activeId !== undefined) {
            targets.push({
                id: activeId,
                wasDeleted: false,
                blocks: stack.blocks,
            });
        } else if (deletedId !== undefined) {
            targets.push({
                id: deletedId,
                wasDeleted: true,
                blocks: stack.blocks,
            });
        } else {
            inserts.push({
                blocks: [...stack.blocks],
                gardenId,
                positionX: stack.x,
                positionY: stack.y,
            });
        }
    }

    if (targets.length > 0) {
        const updatedRows = await db
            .update(gardenStacks)
            .set({
                blocks: sql`target.blocks`,
                isDeleted: false,
            })
            .from(
                sql`(values ${sql.join(
                    targets.map(
                        (target) =>
                            sql`(${target.id}::integer, ${target.wasDeleted}::boolean, ${gardenStackBlocksArraySql(target.blocks)})`,
                    ),
                    sql`, `,
                )}) as target(id, was_deleted, blocks)`,
            )
            .where(
                and(
                    eq(gardenStacks.gardenId, gardenId),
                    sql`${gardenStacks.id} = target.id`,
                    sql`${gardenStacks.isDeleted} = target.was_deleted`,
                ),
            )
            .returning({ id: gardenStacks.id });
        if (updatedRows.length !== targets.length) {
            throw new Error('Garden stacks changed before the block append.');
        }
    }
    if (inserts.length > 0) {
        await db.insert(gardenStacks).values(inserts);
    }

    const revived = targets.filter((target) => target.wasDeleted).length;
    return {
        inserted: inserts.length,
        revived,
        updated: targets.length - revived,
    };
}

export async function deleteGardenStack(
    gardenId: number,
    { x, y }: { x: number; y: number },
    db: DatabaseClient = storage(),
) {
    await db
        .update(gardenStacks)
        .set({ isDeleted: true })
        .where(
            and(
                eq(gardenStacks.gardenId, gardenId),
                eq(gardenStacks.positionX, x),
                eq(gardenStacks.positionY, y),
            ),
        );
}

export async function deleteGardenStacks(gardenId: number) {
    await storage()
        .update(gardenStacks)
        .set({ isDeleted: true })
        .where(eq(gardenStacks.gardenId, gardenId));
}
