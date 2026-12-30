import {
    and,
    eq,
    inArray,
    isNull,
    like,
    lt,
    notExists,
    or,
    type SQL,
    sql,
} from 'drizzle-orm';
import { bustScheduleCache } from '../cache/scheduleCache';
import { accountAchievements } from '../schema/achievementsSchema';
import {
    aiAccountLimitOverrides,
    aiChatConversations,
    aiUsageLedger,
} from '../schema/aiChatSchema';
import {
    communityEditRequestChanges,
    communityEditRequests,
} from '../schema/communityEditsSchema';
import { deliveryAddresses, deliveryRunStops } from '../schema/deliverySchema';
import { events } from '../schema/eventsSchema';
import {
    gardens as dbGardens,
    raisedBeds as dbRaisedBeds,
    gardenBlocks,
    gardenStacks,
    gardenVisitStates,
    raisedBedFields,
    raisedBedPlantings,
    raisedBedSensors,
} from '../schema/gardenSchema';
import {
    harvestTraceLinks,
    harvestTraceScans,
} from '../schema/harvestTraceSchema';
import {
    notificationEmailLog,
    notifications,
} from '../schema/notificationsSchema';
import { operations } from '../schema/operationsSchema';
import { outletOfferReservations } from '../schema/outletSchema';
import { shoppingCartItems, shoppingCarts } from '../schema/shoppingCartSchema';
import { transactions } from '../schema/transactionSchema';
import {
    accountInvitations,
    accounts,
    accountUsers,
    users,
} from '../schema/usersSchema';
import { storage } from '../storage';
import { deletionGardenVersion } from './accountDeletionDetails';
import {
    AccountDeletionScopeChangedError,
    assertAccountDeletionEligible,
} from './accountDeletionEligibility';
import { deleteAccountEmailLogs } from './accountDeletionEmails';
import {
    type AccountDeletionFenceTransaction,
    lockAccountForDeletionLifecycle,
    markAccountDeletionStarted,
} from './accountDeletionFenceRepo';
import { acquisitionAggregateId } from './acquisitionRepo';
import { deleteAdventPhysicalGiftSurveyData } from './adventPhysicalGiftsRepo';
import { withCheckoutCartItemLocks } from './checkoutCartItemLock';
import { knownEventTypes } from './eventsRepo';
import { removeGardenPreviewAndQueueBlobDeletionUsing } from './gardenPreviewsRepo';
import {
    getGardenBoxInventoryAggregateId,
    getInventoryAggregateId,
} from './inventoryRepo';
import { deleteLegacyGardenStructureRows } from './legacyGardenStructuresCleanup';
import { queuePostHogErasures } from './postHogErasuresRepo';
import { lockAndAssertShoppingCartsMutable } from './stripeCheckoutAttemptRepo';
import { deleteUserAuthenticationData } from './usersRepo';

const GARDEN_EVENT_TYPES = Object.values(knownEventTypes.gardens);
const INVENTORY_EVENT_TYPES = Object.values(knownEventTypes.inventory);

async function deleteNotificationsMatching(
    db: AccountDeletionFenceTransaction,
    where: SQL,
) {
    const notificationIds = db
        .select({ id: notifications.id })
        .from(notifications)
        .where(where);
    await db
        .delete(notificationEmailLog)
        .where(inArray(notificationEmailLog.notificationId, notificationIds));
    await db.delete(notifications).where(where);
}

type DeletionTarget = {
    userId: string;
    expectedHasOtherAccounts?: boolean;
    expectedGardenVersion?: string;
    inactiveBefore?: Date;
};

type DeletionContext = {
    db: AccountDeletionFenceTransaction;
    accountId: string;
    cartIds: number[];
    itemIds: number[];
};

// Checkout takes item locks before account and cart locks. Take the same locks,
// then re-read the membership of the carts before using the initial snapshot.
async function withEligibleAccount<T>(
    accountId: string,
    run: (context: DeletionContext, deleteUser: boolean) => Promise<T>,
    target?: DeletionTarget,
) {
    const carts = await storage().query.shoppingCarts.findMany({
        columns: { id: true },
        where: eq(shoppingCarts.accountId, accountId),
    });
    const cartIds = carts.map((cart) => cart.id);
    const items = await storage().query.shoppingCartItems.findMany({
        columns: { id: true },
        where: inArray(shoppingCartItems.cartId, cartIds),
    });
    const itemIds = items.map((item) => item.id);
    return withCheckoutCartItemLocks(itemIds, async (db) => {
        if (!(await lockAccountForDeletionLifecycle(accountId, db))) {
            return undefined;
        }
        const deleteUser = target
            ? await lockDeletionMemberships(db, accountId, target)
            : false;
        if (deleteUser === undefined) return undefined;
        await lockAndAssertShoppingCartsMutable(cartIds, db);
        const liveCarts = await db.query.shoppingCarts.findMany({
            columns: { id: true },
            where: eq(shoppingCarts.accountId, accountId),
        });
        const liveItems = await db.query.shoppingCartItems.findMany({
            columns: { id: true },
            where: inArray(shoppingCartItems.cartId, cartIds),
        });
        const expectedCarts = new Set(cartIds);
        const expectedItems = new Set(itemIds);
        if (
            liveCarts.length !== expectedCarts.size ||
            liveCarts.some((cart) => !expectedCarts.has(cart.id)) ||
            liveItems.length !== expectedItems.size ||
            liveItems.some((item) => !expectedItems.has(item.id))
        ) {
            throw new Error('Shopping carts changed during account deletion.');
        }
        await assertAccountDeletionEligible(accountId, db);
        return run({ db, accountId, cartIds, itemIds }, deleteUser);
    });
}

async function clearDraftCarts({
    db,
    accountId,
    cartIds,
    itemIds,
}: DeletionContext) {
    await markAccountDeletionStarted(accountId, db);
    // Reservations retain hard FKs to the account, cart and item. Only draft
    // carts can pass eligibility. Never detach or erase commercial records.
    await db
        .delete(outletOfferReservations)
        .where(
            or(
                eq(outletOfferReservations.accountId, accountId),
                inArray(outletOfferReservations.cartId, cartIds),
                inArray(outletOfferReservations.cartItemId, itemIds),
            ),
        );
    if (cartIds.length > 0) {
        await db
            .delete(shoppingCartItems)
            .where(inArray(shoppingCartItems.cartId, cartIds));
        await db
            .delete(shoppingCarts)
            .where(inArray(shoppingCarts.id, cartIds));
    }
}

// Standalone callers can persist the fence. Full deletion instead keeps the
// fence, carts, login and all other writes in the same transaction.
export async function fenceAccountShoppingCartsForDeletion(accountId: string) {
    return (
        (await withEligibleAccount(accountId, async (context) => {
            await clearDraftCarts(context);
            return true;
        })) ?? false
    );
}

async function lockDeletionMemberships(
    db: AccountDeletionFenceTransaction,
    accountId: string | undefined,
    { userId, expectedHasOtherAccounts, inactiveBefore }: DeletionTarget,
) {
    // Cleanup only owns users who still match its original inactivity cutoff.
    // The row lock serializes promotion, activity touches and new memberships.
    const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(
            and(
                eq(users.id, userId),
                inactiveBefore
                    ? and(
                          eq(users.isTemporary, true),
                          lt(users.lastActiveAt, inactiveBefore),
                      )
                    : undefined,
            ),
        )
        .for('update');
    if (inactiveBefore && !user) return undefined;

    const memberships = await db
        .select({
            accountId: accountUsers.accountId,
            userId: accountUsers.userId,
        })
        .from(accountUsers)
        .where(
            or(
                accountId !== undefined
                    ? eq(accountUsers.accountId, accountId)
                    : undefined,
                eq(accountUsers.userId, userId),
            ),
        )
        .orderBy(accountUsers.id)
        .for('update');
    if (accountId === undefined) {
        // Skip a formerly unassigned temporary user who joined an account.
        return inactiveBefore && !memberships.length ? true : undefined;
    }
    // Internal cleanup can encounter an orphaned account with no user row.
    // A user-scoped confirmation can never authorize that case.
    if (
        !user &&
        !memberships.length &&
        expectedHasOtherAccounts === undefined
    ) {
        return false;
    }
    const members = memberships.filter((row) => row.accountId === accountId);
    const hasOtherAccounts = memberships.some(
        (row) => row.accountId !== accountId,
    );
    if (
        !user ||
        members.length !== 1 ||
        members[0]?.userId !== userId ||
        (expectedHasOtherAccounts !== undefined &&
            expectedHasOtherAccounts !== hasOtherAccounts)
    ) {
        throw new AccountDeletionScopeChangedError();
    }
    return !hasOtherAccounts;
}

async function deleteUserData(
    db: AccountDeletionFenceTransaction,
    userId: string,
) {
    // Requests belong to their submitter. Removing them and their field diffs
    // leaves any published directory content intact. A reviewer’s departure
    // must not erase the submissions of other users.
    const submitted = eq(communityEditRequests.submitterUserId, userId);
    const requestIds = db
        .select({ id: communityEditRequests.id })
        .from(communityEditRequests)
        .where(submitted);
    await db
        .delete(communityEditRequestChanges)
        .where(inArray(communityEditRequestChanges.requestId, requestIds));
    await db.delete(communityEditRequests).where(submitted);
    await db
        .update(communityEditRequests)
        .set({ reviewerUserId: null, reviewerName: null })
        .where(eq(communityEditRequests.reviewerUserId, userId));
    await deleteNotificationsMatching(db, eq(notifications.userId, userId));
    await db
        .delete(notificationEmailLog)
        .where(eq(notificationEmailLog.userId, userId));
    await db
        .delete(gardenVisitStates)
        .where(eq(gardenVisitStates.userId, userId));
    await db
        .delete(events)
        .where(
            or(
                eq(events.aggregateId, userId),
                and(
                    eq(events.aggregateId, acquisitionAggregateId(userId)),
                    inArray(
                        events.type,
                        Object.values(knownEventTypes.acquisition),
                    ),
                ),
            ),
        );
    await deleteUserAuthenticationData(userId, db);
    await db.delete(users).where(eq(users.id, userId));
}

// New starter blocks record a zero price. A null price can represent a
// legacy purchase or pack unit. Keep those, and beds with any farm history.
async function deleteUnusedStarterBeds(
    db: AccountDeletionFenceTransaction,
    accountId: string,
    gardenIds: number[],
    raisedBedIds: number[],
) {
    const noReferences = [
        raisedBedFields,
        raisedBedPlantings,
        raisedBedSensors,
        operations,
        shoppingCartItems,
        harvestTraceLinks,
    ].map((table) =>
        notExists(
            db
                .select({ id: table.id })
                .from(table)
                .where(eq(table.raisedBedId, dbRaisedBeds.id)),
        ),
    );
    const freeBlock = db
        .select({ id: gardenBlocks.id })
        .from(gardenBlocks)
        .where(
            and(
                eq(gardenBlocks.gardenId, dbRaisedBeds.gardenId),
                eq(gardenBlocks.name, 'Raised_Bed'),
                eq(gardenBlocks.paidSunflowers, 0),
            ),
        );
    // Numeric event keys overlap across aggregate families.
    const history = db
        .select({ id: events.id })
        .from(events)
        .where(
            or(
                and(
                    eq(events.aggregateId, sql`${dbRaisedBeds.id}::text`),
                    inArray(
                        events.type,
                        Object.values(knownEventTypes.raisedBeds),
                    ),
                ),
                and(
                    like(
                        events.aggregateId,
                        sql`${dbRaisedBeds.id}::text || '|%'`,
                    ),
                    inArray(
                        events.type,
                        Object.values(knownEventTypes.raisedBedFields),
                    ),
                ),
            ),
        );
    await db
        .delete(dbRaisedBeds)
        .where(
            and(
                inArray(dbRaisedBeds.id, raisedBedIds),
                eq(dbRaisedBeds.accountId, accountId),
                inArray(dbRaisedBeds.gardenId, gardenIds),
                eq(dbRaisedBeds.status, 'new'),
                isNull(dbRaisedBeds.physicalId),
                inArray(dbRaisedBeds.blockId, freeBlock),
                ...noReferences,
                notExists(history),
            ),
        );
}

async function deleteGardenData(
    db: AccountDeletionFenceTransaction,
    accountId: string,
    expectedGardenVersion?: string,
) {
    // The account row already blocks new gardens. Lock existing ones to keep
    // the set the customer reviewed stable until the transaction commits.
    const gardens = await db
        .select({
            id: dbGardens.id,
            name: dbGardens.name,
            isDeleted: dbGardens.isDeleted,
        })
        .from(dbGardens)
        .where(eq(dbGardens.accountId, accountId))
        .orderBy(dbGardens.id)
        .for('update');
    if (
        expectedGardenVersion !== undefined &&
        expectedGardenVersion !==
            deletionGardenVersion(gardens.filter((garden) => !garden.isDeleted))
    ) {
        throw new AccountDeletionScopeChangedError();
    }
    // Include soft-deleted gardens and blocks, which still hold foreign keys.
    const gardenIds = gardens.map((garden) => garden.id);
    const gardenAggregateIds = gardenIds.map(String);
    const ownedGardenBlocks = await db.query.gardenBlocks.findMany({
        columns: { id: true, gardenId: true, name: true },
        where: inArray(gardenBlocks.gardenId, gardenIds),
    });
    const gardenBoxInventoryAggregateIds = ownedGardenBlocks
        .filter((block) => block.name === 'GardenBox')
        .map((block) =>
            getGardenBoxInventoryAggregateId({
                accountId,
                gardenId: block.gardenId,
                blockId: block.id,
            }),
        );

    const inventoryAggregateIds = [
        getInventoryAggregateId(accountId),
        ...gardenBoxInventoryAggregateIds,
    ];
    await db
        .delete(events)
        .where(
            and(
                inArray(events.type, INVENTORY_EVENT_TYPES),
                inArray(events.aggregateId, inventoryAggregateIds),
            ),
        );

    if (gardenAggregateIds.length > 0) {
        await db
            .delete(events)
            .where(
                and(
                    inArray(events.type, GARDEN_EVENT_TYPES),
                    inArray(events.aggregateId, gardenAggregateIds),
                ),
            );
    }

    const gardenBlockIds = ownedGardenBlocks.map((block) => block.id);
    const raisedBedWhere =
        gardenIds.length > 0
            ? or(
                  eq(dbRaisedBeds.accountId, accountId),
                  inArray(dbRaisedBeds.gardenId, gardenIds),
              )
            : eq(dbRaisedBeds.accountId, accountId);
    const raisedBeds = await db
        .select({ id: dbRaisedBeds.id })
        .from(dbRaisedBeds)
        .where(raisedBedWhere)
        .orderBy(dbRaisedBeds.id)
        .for('update');
    const raisedBedIds = raisedBeds.map((raisedBed) => raisedBed.id);

    // Delete account-owned notifications, plus any notification whose FK
    // targets a garden dependency being physically removed. Email log rows
    // do not cascade and must be removed first in the same transaction.
    const notificationConditions: SQL[] = [
        eq(notifications.accountId, accountId),
    ];
    if (gardenIds.length > 0) {
        notificationConditions.push(inArray(notifications.gardenId, gardenIds));
    }
    if (raisedBedIds.length > 0) {
        notificationConditions.push(
            inArray(notifications.raisedBedId, raisedBedIds),
        );
    }
    if (gardenBlockIds.length > 0) {
        notificationConditions.push(
            inArray(notifications.blockId, gardenBlockIds),
        );
    }
    const notificationWhere = or(...notificationConditions);
    if (notificationWhere) {
        await deleteNotificationsMatching(db, notificationWhere);
    }

    // AI conversations and usage are account-owned personal data. Delete
    // them before gardens; detach only cross-account conversations that
    // happen to retain an FK to a garden dependency being erased.
    await db
        .delete(aiUsageLedger)
        .where(eq(aiUsageLedger.accountId, accountId));
    await db
        .delete(aiChatConversations)
        .where(eq(aiChatConversations.accountId, accountId));
    if (gardenIds.length > 0) {
        await db
            .update(aiChatConversations)
            .set({ gardenId: null })
            .where(inArray(aiChatConversations.gardenId, gardenIds));
    }
    if (raisedBedIds.length > 0) {
        await db
            .update(aiChatConversations)
            .set({ raisedBedId: null })
            .where(inArray(aiChatConversations.raisedBedId, raisedBedIds));
    }
    await db
        .delete(aiAccountLimitOverrides)
        .where(eq(aiAccountLimitOverrides.accountId, accountId));

    const visitStateConditions: SQL[] = [
        eq(gardenVisitStates.accountId, accountId),
    ];
    if (gardenIds.length > 0) {
        visitStateConditions.push(
            inArray(gardenVisitStates.gardenId, gardenIds),
        );
    }
    const visitStateWhere = or(...visitStateConditions);
    if (visitStateWhere) {
        await db.delete(gardenVisitStates).where(visitStateWhere);
    }

    // Check trace and cart references before they are detached below.
    if (raisedBedIds.length > 0 && gardenIds.length > 0) {
        await deleteUnusedStarterBeds(db, accountId, gardenIds, raisedBedIds);
    }

    // Trace links are account-owned records with non-null garden/bed FKs.
    // Preserve delivery history by detaching its nullable pointer, then
    // remove scans before their parent links.
    const traceConditions: SQL[] = [eq(harvestTraceLinks.accountId, accountId)];
    if (gardenIds.length > 0) {
        traceConditions.push(inArray(harvestTraceLinks.gardenId, gardenIds));
    }
    if (raisedBedIds.length > 0) {
        traceConditions.push(
            inArray(harvestTraceLinks.raisedBedId, raisedBedIds),
        );
    }
    const traceWhere = or(...traceConditions);
    if (traceWhere) {
        const traceLinkIds = db
            .select({ id: harvestTraceLinks.id })
            .from(harvestTraceLinks)
            .where(traceWhere);
        await db
            .update(deliveryRunStops)
            .set({ pickupTraceLinkId: null })
            .where(inArray(deliveryRunStops.pickupTraceLinkId, traceLinkIds));
        await db
            .delete(harvestTraceScans)
            .where(inArray(harvestTraceScans.harvestTraceLinkId, traceLinkIds));
        await db.delete(harvestTraceLinks).where(traceWhere);
    }

    // Retain paid/commercial history, but remove garden/bed FKs before the
    // referenced garden rows are physically deleted.
    if (gardenIds.length > 0) {
        await db
            .update(shoppingCartItems)
            .set({ gardenId: null })
            .where(inArray(shoppingCartItems.gardenId, gardenIds));
    }
    if (raisedBedIds.length > 0) {
        await db
            .update(shoppingCartItems)
            .set({ raisedBedId: null })
            .where(inArray(shoppingCartItems.raisedBedId, raisedBedIds));
    }

    if (gardenIds.length > 0) {
        await db
            .update(transactions)
            .set({ gardenId: null })
            .where(inArray(transactions.gardenId, gardenIds));
    }

    // Retained beds outlive their account. Remove customer-provided names
    // along with ownership and release any associated sensors.
    if (raisedBedIds.length > 0) {
        await db
            .update(dbRaisedBeds)
            .set({
                name: 'Gredica',
                status: 'abandoned',
                accountId: null,
                gardenId: null,
                blockId: null,
            })
            .where(inArray(dbRaisedBeds.id, raisedBedIds));
        await db
            .update(raisedBedSensors)
            .set({ isDeleted: true })
            .where(inArray(raisedBedSensors.raisedBedId, raisedBedIds));
    }
    const previewPathnames: string[] = [];
    if (gardenIds.length > 0) {
        for (const gardenId of gardenIds) {
            const removed = await removeGardenPreviewAndQueueBlobDeletionUsing(
                db,
                gardenId,
                'garden_deleted',
            );
            previewPathnames.push(...removed.map(({ pathname }) => pathname));
            await deleteLegacyGardenStructureRows(gardenId, db);
        }
        await db
            .delete(gardenStacks)
            .where(inArray(gardenStacks.gardenId, gardenIds));
        await db
            .delete(gardenBlocks)
            .where(inArray(gardenBlocks.gardenId, gardenIds));
        await db.delete(dbGardens).where(inArray(dbGardens.id, gardenIds));
    }
    return { deletedGardens: gardenIds.length > 0, previewPathnames };
}

/**
 * Delete one account atomically, retaining login and user data while another
 * membership exists. A retry after committed deletion finds no account.
 */
export async function deleteAccountWithDependencies(
    accountId: string,
    userId: string,
    expectedHasOtherAccounts?: boolean,
    expectedGardenVersion?: string,
) {
    return deleteAccount(accountId, {
        userId,
        expectedHasOtherAccounts,
        expectedGardenVersion,
    });
}

/** Recheck a scheduled cleanup candidate before deleting any of its data. */
export async function deleteInactiveTemporaryAccount(
    userId: string,
    inactiveBefore: Date,
    accountId?: string,
) {
    const target = { userId, inactiveBefore };
    if (accountId !== undefined) return deleteAccount(accountId, target);
    return storage().transaction(async (db) => {
        if (!(await lockDeletionMemberships(db, undefined, target)))
            return undefined;
        await deleteUserData(db, userId);
        await queuePostHogErasures(db, [userId]);
        return { deletedUser: true };
    });
}

async function deleteAccount(accountId: string, target: DeletionTarget) {
    const { userId } = target;
    const outcome = await withEligibleAccount(
        accountId,
        async (context, deletedUser) => {
            const { db } = context;
            await clearDraftCarts(context);
            const gardens = await deleteGardenData(
                db,
                accountId,
                target.expectedGardenVersion,
            );
            await db
                .delete(deliveryAddresses)
                .where(eq(deliveryAddresses.accountId, accountId));
            await db
                .delete(accountInvitations)
                .where(eq(accountInvitations.accountId, accountId));
            await db
                .delete(accountAchievements)
                .where(eq(accountAchievements.accountId, accountId));
            await deleteAccountEmailLogs(db, {
                accountId,
                userId,
                deletingUser: deletedUser,
            });
            await deleteAdventPhysicalGiftSurveyData(accountId, db);
            await db
                .delete(accountUsers)
                .where(eq(accountUsers.accountId, accountId));
            if (deletedUser) {
                await deleteUserData(db, userId);
            }
            await db.delete(events).where(eq(events.aggregateId, accountId));
            await db.delete(accounts).where(eq(accounts.id, accountId));
            await queuePostHogErasures(
                db,
                deletedUser ? [accountId, userId] : [accountId],
            );
            return { deletedUser, ...gardens };
        },
        target,
    );
    if (!outcome) return undefined;
    if (outcome.deletedGardens) {
        try {
            await bustScheduleCache();
        } catch {
            console.error(
                '[AccountDelete] Failed to invalidate schedule cache.',
            );
        }
    }
    return {
        deletedUser: outcome.deletedUser,
        ...(outcome.previewPathnames.length
            ? { previewPathnames: outcome.previewPathnames }
            : {}),
    };
}
