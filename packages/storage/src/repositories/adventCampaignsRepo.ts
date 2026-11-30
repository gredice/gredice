import { and, asc, eq, sql } from 'drizzle-orm';
import {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    adventCampaignDaySchema,
    adventCampaignIdSchema,
    adventCampaignReceiptSchema,
} from '../adventCampaignContract';
import { entities, events } from '../schema';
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
import { addInventoryItem } from './inventoryRepo';

export {
    type AdventCampaignReceipt,
    type AdventCampaignReward,
    adventCampaignDaySchema,
    adventCampaignIdSchema,
    adventCampaignReceiptSchema,
    adventCampaignRewardSchema,
} from '../adventCampaignContract';

export async function getAdventCampaignReceipts(
    accountId: string,
    campaignId: string,
    db:
        | ReturnType<typeof storage>
        | AccountDeletionFenceTransaction = storage(),
): Promise<AdventCampaignReceipt[]> {
    const receipts = await db.query.events.findMany({
        columns: { data: true },
        where: and(
            eq(events.aggregateId, accountId),
            eq(events.type, knownEventTypes.occasions.adventCampaignDayOpened),
            eq(sql<string>`${events.data}->>'campaignId'`, campaignId),
        ),
        orderBy: [asc(events.id)],
    });
    return receipts.map(({ data }) => adventCampaignReceiptSchema.parse(data));
}

export class AdventCampaignInventoryUnavailableError extends Error {
    override readonly name = 'AdventCampaignInventoryUnavailableError';

    constructor() {
        super('An Advent reward is unavailable in the published directory.');
    }
}

export async function openAdventCampaignDay({
    accountId,
    campaignId,
    day,
    resolveRewards,
    clock = () => new Date(),
}: {
    accountId: string;
    campaignId: string;
    day: number;
    resolveRewards: (context: {
        now: Date;
        openedDays: number[];
    }) =>
        | readonly AdventCampaignReward[]
        | Promise<readonly AdventCampaignReward[]>;
    clock?: () => Date;
}): Promise<{ receipt: AdventCampaignReceipt; replayed: boolean }> {
    adventCampaignIdSchema.parse(campaignId);
    adventCampaignDaySchema.parse(day);

    // Keep the existing wallet-before-account lock order. The account row
    // lock serializes openings across days before reading attendance.
    return withSunflowerAccountTransaction(accountId, (walletTx) =>
        withAccountDeletionFenceTransaction(
            accountId,
            async (tx) => {
                const receipts = await getAdventCampaignReceipts(
                    accountId,
                    campaignId,
                    tx,
                );
                const existing = receipts.find(
                    (receipt) => receipt.day === day,
                );
                if (existing) {
                    return { receipt: existing, replayed: true };
                }

                const now = clock();
                const openedAt = now.toISOString();
                const rewards = await resolveRewards({
                    now,
                    openedDays: receipts.map((receipt) => receipt.day),
                });
                const receipt = adventCampaignReceiptSchema.parse({
                    campaignId,
                    day,
                    openedAt,
                    rewards,
                });
                const source = `advent:${campaignId}:${day}`;

                for (const reward of receipt.rewards) {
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
                return { receipt, replayed: false };
            },
            walletTx,
        ),
    );
}
