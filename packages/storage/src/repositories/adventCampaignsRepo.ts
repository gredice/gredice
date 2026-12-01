import { adventTreeBlockName } from '@gredice/js/adventGiftBoxes';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    adventCampaignDaySchema,
    adventCampaignIdSchema,
    adventCampaignReceiptSchema,
} from '../adventCampaignContract';
import {
    entities,
    events,
    gardenBlocks,
    gardenStacks,
    gardens,
} from '../schema';
import { storage } from '../storage';
import {
    type AccountDeletionFenceTransaction,
    withAccountDeletionFenceTransaction,
} from './accountDeletionFenceRepo';
import {
    earnSunflowers,
    withSunflowerAccountTransaction,
} from './accountsRepo';
import { createEvent, knownEvents, knownEventTypes } from './events';
import {
    addInventoryItem,
    getGardenBoxInventory,
    getInventory,
} from './inventoryRepo';

export {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    advent2026OutletCouponDiscountPercent,
    advent2026OutletCouponExpiresAt,
    adventCampaignDaySchema,
    adventCampaignIdSchema,
    adventCampaignReceiptSchema,
    adventCampaignRewardSchema,
} from '../adventCampaignContract';

export async function getAdventCampaignReceipts(
    accountId: string,
    campaignId: string,
    db?: ReturnType<typeof storage> | AccountDeletionFenceTransaction,
): Promise<AdventCampaignReceipt[]> {
    return (await getAdventCampaignProgress(accountId, campaignId, db))
        .receipts;
}

export async function getAdventCampaignProgress(
    accountId: string,
    campaignId: string,
    db:
        | ReturnType<typeof storage>
        | AccountDeletionFenceTransaction = storage(),
) {
    const dayOpened = knownEventTypes.occasions.adventCampaignDayOpened;
    const giftEarned =
        knownEventTypes.occasions.adventCampaignPhysicalGiftEarned;
    const entries = await db.query.events.findMany({
        columns: { data: true, type: true },
        where: and(
            eq(events.aggregateId, accountId),
            or(
                and(
                    eq(events.type, dayOpened),
                    eq(sql<string>`${events.data}->>'campaignId'`, campaignId),
                ),
                and(
                    eq(events.type, giftEarned),
                    eq(sql<string>`${events.data}->>'calendarId'`, campaignId),
                ),
            ),
        ),
        orderBy: [asc(events.id)],
    });
    const receipts = entries
        .filter(({ type }) => type === dayOpened)
        .map(({ data }) => adventCampaignReceiptSchema.parse(data));
    return {
        receipts,
        physicalGiftEarned: entries.some(({ type }) => type === giftEarned),
    };
}

export class AdventCampaignInventoryUnavailableError extends Error {
    override readonly name = 'AdventCampaignInventoryUnavailableError';

    constructor() {
        super('An Advent reward is unavailable in the published directory.');
    }
}

async function accountHasAdventTree(
    accountId: string,
    entityId: string,
    db: AccountDeletionFenceTransaction,
) {
    const isTree = (item: { entityTypeName: string; entityId: string }) =>
        item.entityTypeName === 'block' && item.entityId === entityId;
    if ((await getInventory(accountId, db)).some(isTree)) return true;

    const placed = await db
        .selectDistinct({
            id: gardenBlocks.id,
            gardenId: gardenBlocks.gardenId,
            name: gardenBlocks.name,
        })
        .from(gardens)
        .innerJoin(gardenBlocks, eq(gardens.id, gardenBlocks.gardenId))
        .innerJoin(
            gardenStacks,
            and(
                eq(gardens.id, gardenStacks.gardenId),
                eq(gardenStacks.isDeleted, false),
                sql`${gardenBlocks.id} = any(${gardenStacks.blocks})`,
            ),
        )
        .where(
            and(
                eq(gardens.accountId, accountId),
                eq(gardens.isDeleted, false),
                eq(gardens.isSandbox, false),
                eq(gardenBlocks.isDeleted, false),
                inArray(gardenBlocks.name, [adventTreeBlockName, 'GardenBox']),
            ),
        );
    if (placed.some(({ name }) => name === adventTreeBlockName)) return true;

    for (const { id, gardenId } of placed) {
        if (
            (await getGardenBoxInventory(accountId, gardenId, id, db)).some(
                isTree,
            )
        )
            return true;
    }
    return false;
}

export async function openAdventCampaignDay({
    accountId,
    campaignId,
    day,
    physicalGiftRequiredDays,
    firstDayTreeEntityId,
    resolveRewards,
    clock = () => new Date(),
}: {
    accountId: string;
    campaignId: string;
    day: number;
    physicalGiftRequiredDays?: { year: number; totalDays: number };
    firstDayTreeEntityId?: string;
    resolveRewards: (context: {
        now: Date;
        openedDays: readonly number[];
    }) =>
        | readonly AdventCampaignReward[]
        | Promise<readonly AdventCampaignReward[]>;
    clock?: () => Date;
}): Promise<{
    receipt: AdventCampaignReceipt;
    replayed: boolean;
    openedDays: number[];
    physicalGiftEarned: boolean;
}> {
    adventCampaignIdSchema.parse(campaignId);
    adventCampaignDaySchema.parse(day);

    // Keep the existing wallet-before-account lock order. The account row
    // lock serializes openings across days before reading attendance.
    return withSunflowerAccountTransaction(accountId, (walletTx) =>
        withAccountDeletionFenceTransaction(
            accountId,
            async (tx) => {
                const progress = await getAdventCampaignProgress(
                    accountId,
                    campaignId,
                    tx,
                );
                const openedDays = progress.receipts.map(({ day }) => day);
                const existing = progress.receipts.find(
                    (receipt) => receipt.day === day,
                );
                if (existing) {
                    return {
                        receipt: existing,
                        replayed: true,
                        openedDays,
                        physicalGiftEarned: progress.physicalGiftEarned,
                    };
                }

                const now = clock();
                const openedAt = now.toISOString();
                const rewards = [
                    ...(await resolveRewards({ now, openedDays })),
                ];
                if (
                    day === 1 &&
                    firstDayTreeEntityId &&
                    !rewards.some(
                        (reward) =>
                            reward.kind === 'inventory' &&
                            reward.entityTypeName === 'block' &&
                            reward.entityId === firstDayTreeEntityId,
                    ) &&
                    !(await accountHasAdventTree(
                        accountId,
                        firstDayTreeEntityId,
                        tx,
                    ))
                ) {
                    rewards.push({
                        kind: 'inventory',
                        entityTypeName: 'block',
                        entityId: firstDayTreeEntityId,
                        amount: 1,
                        title: 'Adventski bor',
                    });
                }
                const receipt = adventCampaignReceiptSchema.parse({
                    campaignId,
                    day,
                    openedAt,
                    rewards,
                });
                const source = `advent:${campaignId}:${day}`;

                for (const reward of receipt.rewards) {
                    // The account-scoped opening receipt is the coupon grant.
                    // A paid Outlet reservation consumes the coupon separately.
                    if (reward.kind === 'outlet-seedling-coupon') {
                        continue;
                    }
                    if (reward.kind === 'sunflowers') {
                        await earnSunflowers(
                            accountId,
                            reward.amount,
                            source,
                            tx,
                        );
                        continue;
                    }

                    const entity = await tx.query.entities.findFirst({
                        columns: { id: true },
                        where: and(
                            eq(entities.id, Number(reward.entityId)),
                            eq(entities.entityTypeName, reward.entityTypeName),
                            eq(entities.state, 'published'),
                            eq(entities.isDeleted, false),
                        ),
                    });
                    if (!entity) {
                        throw new AdventCampaignInventoryUnavailableError();
                    }
                    await addInventoryItem(
                        accountId,
                        {
                            entityTypeName: reward.entityTypeName,
                            entityId: reward.entityId,
                            amount: reward.amount,
                            source,
                        },
                        tx,
                    );
                }

                await createEvent(
                    knownEvents.occasions.adventCampaignDayOpenedV1(
                        accountId,
                        receipt,
                    ),
                    tx,
                );
                openedDays.push(day);
                let physicalGiftEarned = progress.physicalGiftEarned;
                if (
                    physicalGiftRequiredDays &&
                    !physicalGiftEarned &&
                    new Set(
                        openedDays.filter(
                            (openedDay) =>
                                openedDay <= physicalGiftRequiredDays.totalDays,
                        ),
                    ).size === physicalGiftRequiredDays.totalDays
                ) {
                    await createEvent(
                        knownEvents.occasions.adventCampaignPhysicalGiftEarnedV1(
                            accountId,
                            {
                                calendarId: campaignId,
                                year: physicalGiftRequiredDays.year,
                            },
                        ),
                        tx,
                    );
                    physicalGiftEarned = true;
                }
                return {
                    receipt,
                    replayed: false,
                    openedDays,
                    physicalGiftEarned,
                };
            },
            walletTx,
        ),
    );
}
