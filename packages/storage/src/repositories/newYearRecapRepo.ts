import 'server-only';
import { getAchievementDefinition } from '@gredice/js/achievements';
import { type NewYearRecap, newYearCelebration } from '@gredice/js/newYear';
import {
    and,
    count,
    desc,
    eq,
    gte,
    inArray,
    isNull,
    lt,
    sql,
} from 'drizzle-orm';
import type { EntityStandardized } from '../@types/EntityStandardized';
import { withTransientDatabaseReadRetry } from '../databaseReadRetry';
import {
    gardenAchievementEventTypes,
    getGardenAchievementPlantings,
    getPlantIdBySortId,
    mapGardenAchievementCommands,
} from '../helpers/gardenAchievementEvaluation';
import {
    isHarvestOperation,
    isWateringOperation,
    isWeedingOperation,
} from '../helpers/operationActivities';
import {
    addCalendarDays,
    getTimeZoneDateKey,
    zonedCalendarDateStart,
} from '../helpers/timezoneUtils';
import { neonPoolErrorDetails } from '../neonPoolError';
import {
    accountAchievements,
    accountUsers,
    aiChatConversations,
    aiChatMessages,
    attributeDefinitions,
    attributeValues,
    communityEditRequests,
    DeliveryRequestStates,
    events,
    gardenBlocks,
    gardenLikes,
    gardens,
    operations,
    raisedBedFields,
    raisedBeds,
    users,
} from '../schema';
import { storage } from '../storage';
import { getAdventCampaignProgress } from './adventCampaignsRepo';
import { getDeliveryRequestsSummary } from './deliveryRequestsRepo';
import { getEntitiesFormatted } from './entitiesRepo';
import { getAllEvents, knownEventTypes } from './events';
import { getOperations } from './operationsRepo';

const timeZone = newYearCelebration.timeZone;

type YearRange = { from: Date; to: Date };

function isInRange(
    date: Date | null | undefined,
    { from, to }: YearRange,
): date is Date {
    return date != null && date >= from && date < to;
}

/** A failed part is left out of the recap. It never fails the other parts. */
async function recapPart<T>(part: string, read: () => Promise<T>) {
    try {
        return await read();
    } catch (error) {
        // Database errors carry the query parameters, so log no message.
        console.error('New Year recap part could not be read', {
            part,
            name: error instanceof Error ? error.name : typeof error,
            ...neonPoolErrorDetails(error),
        });
        return null;
    }
}

async function readMemberSince(userId: string) {
    const [user] = await withTransientDatabaseReadRetry(
        () =>
            storage()
                .select({ createdAt: users.createdAt })
                .from(users)
                .where(eq(users.id, userId)),
        { operation: 'new-year-recap-member-since' },
    );
    if (!user) {
        throw new Error('The user of the recap does not exist.');
    }
    return user.createdAt;
}

/** Every bed the account has or had, deleted ones included, without play beds. */
function readRaisedBeds(accountId: string) {
    return storage()
        .select({
            id: raisedBeds.id,
            gardenId: raisedBeds.gardenId,
            physicalId: raisedBeds.physicalId,
            status: raisedBeds.status,
            createdAt: raisedBeds.createdAt,
            isDeleted: sql<boolean>`${raisedBeds.isDeleted} or coalesce(${gardens.isDeleted}, false)`,
        })
        .from(raisedBeds)
        .leftJoin(gardens, eq(gardens.id, raisedBeds.gardenId))
        .where(
            and(
                eq(raisedBeds.accountId, accountId),
                sql`${gardens.isSandbox} is not true`,
            ),
        );
}

type RecapRaisedBed = Awaited<ReturnType<typeof readRaisedBeds>>[number];

function countRaisedBeds(beds: readonly RecapRaisedBed[], { to }: YearRange) {
    // Two nine-field blocks of an older garden can be one bed with one label.
    return new Set(
        beds
            .filter(
                (bed) =>
                    bed.status === 'active' &&
                    !bed.isDeleted &&
                    bed.createdAt < to,
            )
            .map((bed) =>
                bed.physicalId
                    ? `label:${bed.gardenId}:${bed.physicalId}`
                    : `bed:${bed.id}`,
            ),
    ).size;
}

/**
 * Some plants are first recorded as sprouted, without their sowing. An
 * earlier sowing still counts before it.
 */
function readSproutingAsSowing<T extends { data: unknown }>(event: T) {
    const { data } = event;
    return data &&
        typeof data === 'object' &&
        'status' in data &&
        data.status === 'sprouted'
        ? { ...event, data: { ...data, status: 'sowed' } }
        : event;
}

/** Plants whose first sowing falls in the year, with their latest known sort. */
async function readSowings(
    accountId: string,
    beds: readonly RecapRaisedBed[],
    range: YearRange,
) {
    const bedIds = beds.map(({ id }) => id);
    if (bedIds.length === 0) return [];

    const knownBedIds = new Set(bedIds);
    const [fields, accountPlantings] = await Promise.all([
        storage()
            .selectDistinct({
                raisedBedId: raisedBedFields.raisedBedId,
                positionIndex: raisedBedFields.positionIndex,
            })
            // Events outlive a removed field, so removed fields count too.
            .from(raisedBedFields)
            .where(inArray(raisedBedFields.raisedBedId, bedIds)),
        getGardenAchievementPlantings(accountId),
    ]);
    const plantings = accountPlantings.filter(({ raisedBedId }) =>
        knownBedIds.has(raisedBedId),
    );
    // Exact aggregate ids keep this on the event index. A prefix match on the
    // bed id would scan every planting event there is.
    const plantEvents = await getAllEvents(
        [...gardenAchievementEventTypes],
        [
            ...fields.map(
                ({ raisedBedId, positionIndex }) =>
                    `${raisedBedId}|${positionIndex}`,
            ),
            ...plantings
                .filter(
                    ({ configurationSource }) =>
                        configurationSource === 'selected',
                )
                .map(({ eventAggregateId }) => eventAggregateId),
        ],
    );

    const cycles = new Map<string, { plantSortId?: number; sownAt?: Date }>();
    for (const command of mapGardenAchievementCommands({
        events: plantEvents.map(readSproutingAsSowing),
        plantings,
        raisedBedAccountId: new Map(bedIds.map((id) => [id, accountId])),
    })) {
        const cycle = cycles.get(command.cycleId) ?? {};
        cycles.set(command.cycleId, cycle);
        if (command.kind === 'sow') {
            cycle.sownAt ??= command.at;
        } else if (command.kind === 'start' || command.kind === 'setSort') {
            cycle.plantSortId = command.plantSortId ?? cycle.plantSortId;
        }
    }
    return [...cycles.values()].flatMap(({ plantSortId, sownAt }) =>
        isInRange(sownAt, range) ? [{ plantSortId, sownAt }] : [],
    );
}

type RecapSowing = Awaited<ReturnType<typeof readSowings>>[number];

/** How many times each kind of plant was sown, most often first. */
async function readPlantCounts(sowings: readonly RecapSowing[]) {
    const sortIds = sowings.flatMap(({ plantSortId }) => plantSortId ?? []);
    if (sortIds.length === 0) return [];

    const plantIdBySortId = await getPlantIdBySortId([...new Set(sortIds)]);
    const countByPlantId = new Map<number, number>();
    for (const sortId of sortIds) {
        const plantId = plantIdBySortId.get(sortId);
        if (plantId === undefined) continue;
        countByPlantId.set(plantId, (countByPlantId.get(plantId) ?? 0) + 1);
    }
    return [...countByPlantId]
        .map(([plantId, times]) => ({ plantId, times }))
        .sort((a, b) => b.times - a.times || a.plantId - b.plantId);
}

async function readTopPlant(
    plantCounts: Awaited<ReturnType<typeof readPlantCounts>>,
) {
    const [top, second] = plantCounts;
    // Two favourites are none.
    if (!top || top.times === second?.times) return null;

    // Read by id so a plant that is no longer published keeps its name.
    const [attribute] = await storage()
        .select({ name: attributeValues.value })
        .from(attributeValues)
        .innerJoin(
            attributeDefinitions,
            eq(attributeDefinitions.id, attributeValues.attributeDefinitionId),
        )
        .where(
            and(
                eq(attributeValues.entityId, top.plantId),
                eq(attributeValues.isDeleted, false),
                eq(attributeDefinitions.entityTypeName, 'plant'),
                eq(attributeDefinitions.category, 'information'),
                eq(attributeDefinitions.name, 'name'),
            ),
        )
        .orderBy(desc(attributeValues.id))
        .limit(1);
    const name = attribute?.name?.trim();
    return name ? { name, count: top.times } : null;
}

/** Jobs in play gardens. They need no work on the farm and are not counted. */
async function readSandboxOperationIds(accountId: string) {
    const rows = await storage()
        .select({ id: operations.id })
        .from(operations)
        .leftJoin(raisedBeds, eq(raisedBeds.id, operations.raisedBedId))
        .innerJoin(
            gardens,
            sql`${gardens.id} = coalesce(${operations.gardenId}, ${raisedBeds.gardenId})`,
        )
        .where(
            and(
                eq(operations.accountId, accountId),
                eq(gardens.isSandbox, true),
            ),
        );
    return new Set(rows.map(({ id }) => id));
}

async function readFinishedOperations(accountId: string, range: YearRange) {
    const [accountOperations, sandboxOperationIds] = await Promise.all([
        // Replays the events, so a rescheduled job counts once and a
        // cancelled one not at all.
        getOperations(accountId),
        readSandboxOperationIds(accountId),
    ]);
    return accountOperations.flatMap((operation) =>
        (operation.status === 'completed' ||
            operation.status === 'pendingVerification') &&
        isInRange(operation.completedAt, range) &&
        !sandboxOperationIds.has(operation.id)
            ? [
                  {
                      completedAt: operation.completedAt,
                      entityId: operation.entityId,
                      imageUrls: operation.imageUrls ?? [],
                  },
              ]
            : [],
    );
}

async function countOperationActivities(
    finished: Awaited<ReturnType<typeof readFinishedOperations>>,
) {
    if (finished.length === 0) {
        return { harvests: 0, waterings: 0, weedings: 0 };
    }
    const definitions =
        await getEntitiesFormatted<EntityStandardized>('operation');
    const definitionById = new Map(
        definitions.map((definition) => [definition.id, definition]),
    );
    const countMatching = (
        matches: (definition: EntityStandardized | undefined) => boolean,
    ) =>
        finished.filter(({ entityId }) => matches(definitionById.get(entityId)))
            .length;
    return {
        // Flowers, herbs and some others are harvests too, though they do
        // not count for the achievements.
        harvests: countMatching(
            (definition) =>
                isHarvestOperation(definition) ||
                definition?.attributes?.visualReward === 'harvest',
        ),
        waterings: countMatching(isWateringOperation),
        weedings: countMatching(isWeedingOperation),
    };
}

async function countDeliveries(accountId: string, range: YearRange) {
    const requests = await getDeliveryRequestsSummary(
        accountId,
        DeliveryRequestStates.FULFILLED,
    );
    if (requests.length === 0) return { deliveries: 0, pickups: 0 };

    const sandboxOperationIds = await readSandboxOperationIds(accountId);
    // Each harvest has its own request. The ones handed over together, in one
    // time slot on one day, are one visit.
    const visits = { delivery: new Set<string>(), pickup: new Set<string>() };
    for (const request of requests) {
        const fulfilledAt = request.customerHandoffReceipt?.fulfilledAt;
        if (
            !request.mode ||
            !isInRange(fulfilledAt, range) ||
            sandboxOperationIds.has(request.operationId)
        ) {
            continue;
        }
        visits[request.mode].add(
            `${getTimeZoneDateKey(fulfilledAt, timeZone)}:${request.slot?.id ?? 'none'}`,
        );
    }
    return { deliveries: visits.delivery.size, pickups: visits.pickup.size };
}

// Sunflowers that came from money or back from something undone.
const purchaseOrRefundReason =
    /^(?:payment(?::|$)|sunflowerPackage:|refund(?::|$)|recycle:|gardenPack:(?:refund|recycle):|gardenBlock:[^:]+:recycle:|gardenStructure:.+:refund$)/;

async function readRewards(accountId: string, { from, to }: YearRange) {
    const [rows, members] = await Promise.all([
        storage()
            .select({
                amount: sql<string | null>`${events.data}->>'amount'`,
                reason: sql<string | null>`${events.data}->>'reason'`,
                createdAt: events.createdAt,
            })
            .from(events)
            .where(
                and(
                    eq(events.aggregateId, accountId),
                    inArray(events.type, [
                        knownEventTypes.accounts.earnSunflowers,
                        knownEventTypes.accounts.earnSunflowerDrop,
                    ]),
                    gte(events.createdAt, from),
                    lt(events.createdAt, to),
                ),
            ),
        storage()
            .select({ userId: accountUsers.userId })
            .from(accountUsers)
            .where(eq(accountUsers.accountId, accountId)),
    ]);

    let sunflowersEarned = 0;
    const rewardedDays = new Set<string>();
    for (const { amount, reason, createdAt } of rows) {
        if (reason && purchaseOrRefundReason.test(reason)) continue;
        sunflowersEarned += Number(amount) || 0;
        // The daily gift can be claimed once on a Zagreb day.
        if (reason?.startsWith('daily:')) {
            rewardedDays.add(getTimeZoneDateKey(createdAt, timeZone));
        }
    }

    let longestStreak = 0;
    let streak = 0;
    let previousDay: string | undefined;
    for (const day of [...rewardedDays].sort()) {
        streak =
            previousDay && addCalendarDays(previousDay, 1) === day
                ? streak + 1
                : 1;
        longestStreak = Math.max(longestStreak, streak);
        previousDay = day;
    }
    // The gift belongs to the account and does not say who claimed it. Nobody
    // gets to see how often another member visits, or gets that as their own.
    const isShared = members.length > 1;
    return {
        sunflowersEarned,
        activeDays: isShared ? null : rewardedDays.size,
        longestStreak: isShared ? null : longestStreak,
    };
}

async function countPlacedBlocks(accountId: string, { from, to }: YearRange) {
    const [result] = await storage()
        .select({ count: count() })
        .from(gardenBlocks)
        .innerJoin(gardens, eq(gardens.id, gardenBlocks.gardenId))
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isSandbox, false),
                eq(gardens.isDeleted, false),
                // Storing a block and placing it again makes a new row, so
                // only the blocks that are still there are counted.
                eq(gardenBlocks.isDeleted, false),
                gte(gardenBlocks.createdAt, from),
                lt(gardenBlocks.createdAt, to),
                // The first seconds of a garden hold the blocks it came with.
                sql`${gardenBlocks.createdAt} >= ${gardens.createdAt} + interval '1 minute'`,
            ),
        );
    return result?.count ?? 0;
}

async function countAchievements(accountId: string, { from, to }: YearRange) {
    const rows = await storage()
        .select({ key: accountAchievements.achievementKey })
        .from(accountAchievements)
        .where(
            and(
                eq(accountAchievements.accountId, accountId),
                eq(accountAchievements.status, 'approved'),
                gte(accountAchievements.earnedAt, from),
                lt(accountAchievements.earnedAt, to),
            ),
        );
    return rows.filter(({ key }) => getAchievementDefinition(key)).length;
}

async function countAdventDays(accountId: string, year: number) {
    const { receipts } = await getAdventCampaignProgress(
        accountId,
        `calendar-${year}`,
    );
    return new Set(receipts.map(({ day }) => day)).size;
}

async function countSuncokretQuestions(
    userId: string,
    { from, to }: YearRange,
) {
    const [result] = await storage()
        .select({ count: count() })
        .from(aiChatMessages)
        .innerJoin(
            aiChatConversations,
            eq(aiChatConversations.id, aiChatMessages.conversationId),
        )
        .leftJoin(gardens, eq(gardens.id, aiChatConversations.gardenId))
        .where(
            and(
                eq(aiChatConversations.userId, userId),
                eq(aiChatMessages.role, 'user'),
                gte(aiChatMessages.createdAt, from),
                lt(aiChatMessages.createdAt, to),
                sql`${gardens.isSandbox} is not true`,
            ),
        );
    return result?.count ?? 0;
}

/** Hearts from other people. Members of the account can like it as well. */
async function countGardenLikes(accountId: string, { from, to }: YearRange) {
    const [result] = await storage()
        .select({ count: count() })
        .from(gardenLikes)
        .innerJoin(gardens, eq(gardens.id, gardenLikes.gardenId))
        .leftJoin(
            accountUsers,
            and(
                eq(accountUsers.accountId, gardens.accountId),
                eq(accountUsers.userId, gardenLikes.userId),
            ),
        )
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isSandbox, false),
                eq(gardens.isDeleted, false),
                isNull(accountUsers.userId),
                gte(gardenLikes.createdAt, from),
                lt(gardenLikes.createdAt, to),
            ),
        );
    return result?.count ?? 0;
}

async function countCommunityEdits(userId: string, range: YearRange) {
    const rows = await storage()
        .select({
            appliedAt: communityEditRequests.appliedAt,
            reviewedAt: communityEditRequests.reviewedAt,
            createdAt: communityEditRequests.createdAt,
        })
        .from(communityEditRequests)
        .where(
            and(
                eq(communityEditRequests.submitterUserId, userId),
                eq(communityEditRequests.status, 'applied'),
            ),
        );
    return rows.filter(({ appliedAt, reviewedAt, createdAt }) =>
        isInRange(appliedAt ?? reviewedAt ?? createdAt, range),
    ).length;
}

function getBusiestMonth(dates: readonly Date[]) {
    const countByMonth = new Map<number, number>();
    for (const date of dates) {
        const month = Number(getTimeZoneDateKey(date, timeZone).slice(5, 7));
        countByMonth.set(month, (countByMonth.get(month) ?? 0) + 1);
    }
    const [busiest, second] = [...countByMonth].sort(
        ([, countA], [, countB]) => countB - countA,
    );
    // Two months that were equally busy are not told apart.
    return busiest && busiest[1] !== second?.[1] ? busiest[0] : null;
}

/**
 * What one person did in Gredice in one calendar year in Zagreb.
 *
 * The garden belongs to the account and is shared by its members. Questions,
 * guide suggestions and the joining date belong to the person. Play gardens
 * are never counted.
 *
 * Every read is limited to the account, the user or exact event ids, because
 * many people open the recap at the same moment.
 */
export async function getNewYearRecap({
    accountId,
    userId,
    year,
}: {
    accountId: string;
    userId: string;
    year: number;
}): Promise<NewYearRecap> {
    const range = {
        from: zonedCalendarDateStart(`${year}-01-01`, timeZone),
        to: zonedCalendarDateStart(`${year + 1}-01-01`, timeZone),
    };

    async function readPlants() {
        const beds = await recapPart('raised-beds', () =>
            readRaisedBeds(accountId),
        );
        const sowings =
            beds &&
            (await recapPart('sowings', () =>
                readSowings(accountId, beds, range),
            ));
        const plantCounts =
            sowings &&
            (await recapPart('plant-kinds', () => readPlantCounts(sowings)));
        const topPlant =
            plantCounts &&
            (await recapPart('top-plant', () => readTopPlant(plantCounts)));
        return {
            raisedBeds: beds && countRaisedBeds(beds, range),
            sowings,
            plantKinds: plantCounts?.length ?? null,
            topPlant,
        };
    }

    async function readCare() {
        const finished = await recapPart('operations', () =>
            readFinishedOperations(accountId, range),
        );
        const activities =
            finished &&
            (await recapPart('operation-activities', () =>
                countOperationActivities(finished),
            ));
        return { finished, activities };
    }

    const [
        memberSince,
        plants,
        care,
        visits,
        rewards,
        blocksPlaced,
        achievements,
        adventDays,
        suncokretQuestions,
        likes,
        communityEdits,
    ] = await Promise.all([
        readMemberSince(userId),
        readPlants(),
        readCare(),
        recapPart('deliveries', () => countDeliveries(accountId, range)),
        recapPart('rewards', () => readRewards(accountId, range)),
        recapPart('blocks', () => countPlacedBlocks(accountId, range)),
        recapPart('achievements', () => countAchievements(accountId, range)),
        recapPart('advent', () => countAdventDays(accountId, year)),
        recapPart('suncokret', () => countSuncokretQuestions(userId, range)),
        recapPart('garden-likes', () => countGardenLikes(accountId, range)),
        recapPart('community-edits', () => countCommunityEdits(userId, range)),
    ]);

    return {
        year,
        memberSince: memberSince.toISOString(),
        topPlant: plants.topPlant,
        // With one of the two unknown, another month could be the busiest.
        busiestMonth:
            plants.sowings && care.finished
                ? getBusiestMonth([
                      ...plants.sowings.map(({ sownAt }) => sownAt),
                      ...care.finished.map(({ completedAt }) => completedAt),
                  ])
                : null,
        stats: {
            plantsSown: plants.sowings?.length ?? null,
            plantKinds: plants.plantKinds,
            raisedBeds: plants.raisedBeds,
            harvests: care.activities?.harvests ?? null,
            waterings: care.activities?.waterings ?? null,
            weedings: care.activities?.weedings ?? null,
            careTasks: care.finished?.length ?? null,
            deliveries: visits?.deliveries ?? null,
            pickups: visits?.pickups ?? null,
            photos: care.finished
                ? new Set(care.finished.flatMap(({ imageUrls }) => imageUrls))
                      .size
                : null,
            sunflowersEarned: rewards?.sunflowersEarned ?? null,
            activeDays: rewards?.activeDays ?? null,
            longestStreak: rewards?.longestStreak ?? null,
            blocksPlaced,
            achievements,
            adventDays,
            suncokretQuestions,
            gardenLikes: likes,
            communityEdits,
        },
    };
}
