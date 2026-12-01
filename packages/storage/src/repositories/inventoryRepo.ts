import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { events } from '../schema';
import { storage } from '../storage';
import { withAccountDeletionFenceTransaction } from './accountDeletionFenceRepo';
import {
    createEvent,
    getAllEvents,
    knownEvents,
    knownEventTypes,
} from './events';
import { assertGardenBoxCombinedCapacity } from './gardenPackLifecycleRepo';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
export type GardenBoxInventoryTransaction = TransactionClient;
type DatabaseClient = TransactionClient | StorageClient;

const checkoutInventorySourcePrefix = 'shoppingCartItem:';
const advent2026GrantSource = /^advent:calendar-2026:(?:[1-9]|1\d|2[0-4])$/;
const advent2026PlacementSourcePrefix = 'advent:calendar-2026:place:';
const inventoryLockTails = new Map<string, Promise<void>>();

const adventInventoryBlockPlacementSchema = z.object({
    gardenId: z.number().int().positive(),
    blockId: z.string().min(1),
    entityId: z.string().min(1),
    position: z.object({ x: z.number().int(), y: z.number().int() }),
});

type AdventInventoryBlockPlacement = z.infer<
    typeof adventInventoryBlockPlacementSchema
>;

export const GARDEN_BOX_BLOCK_STACK_LIMIT = 6;
export const GARDEN_BOX_BLOCK_STACK_SIZE = 10;

type InventoryItemEventPayload = {
    entityTypeName: string;
    entityId: string;
    amount: number;
    source?: string | null;
    /** Garden box block units: Sunflowers paid per unit (see below). */
    paidSunflowers?: number | null;
};

type InventoryItemFields = Pick<
    InventoryItemEventPayload,
    'entityTypeName' | 'entityId' | 'amount'
>;

export type CheckoutInventoryConsumption = {
    cartItemId: number;
    source: string;
    entityTypeName: string;
    entityId: string;
    amount: number;
};

export class InventoryConsumptionSourceConflictError extends Error {
    override name = 'InventoryConsumptionSourceConflictError';

    constructor(
        readonly source: string,
        message: string,
    ) {
        super(message);
    }
}

export class GardenBoxInventoryLimitError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'GardenBoxInventoryLimitError';
    }
}

export class GardenBoxInventoryInsufficientError extends Error {
    override readonly name = 'GardenBoxInventoryInsufficientError';

    constructor(
        readonly availableAmount: number,
        readonly requestedAmount: number,
    ) {
        super('Nedovoljno predmeta u vrtnoj kutiji');
    }
}

const INVENTORY_PREFIX = 'inventory:';

function isPgliteTestDatabase() {
    return (
        process.env.TEST_ENV === '1' &&
        process.env.GREDICE_TEST_DB_PROVIDER === 'pglite'
    );
}

async function withInventoryInProcessLock<T>(
    key: string,
    callback: () => Promise<T>,
) {
    const previous = inventoryLockTails.get(key) ?? Promise.resolve();
    let release = () => {};
    const current = new Promise<void>((resolve) => {
        release = resolve;
    });
    const tail = previous.then(() => current);
    inventoryLockTails.set(key, tail);

    await previous;
    try {
        return await callback();
    } finally {
        release();
        if (inventoryLockTails.get(key) === tail) {
            inventoryLockTails.delete(key);
        }
    }
}

export function getInventoryAggregateId(accountId: string) {
    return `${INVENTORY_PREFIX}${accountId}`;
}

export type InventoryItem = {
    entityTypeName: string;
    entityId: string;
    amount: number;
    updatedAt: Date;
};

export type InventoryItemInput = Omit<InventoryItemEventPayload, 'source'>;

export async function addInventoryItem(
    accountId: string,
    payload: InventoryItemEventPayload,
    db: DatabaseClient = storage(),
) {
    await createEvent(
        knownEvents.inventory.addedV1(
            getInventoryAggregateId(accountId),
            payload,
        ),
        db,
    );
}

export function getGardenBoxInventoryAggregateId({
    accountId,
    gardenId,
    blockId,
}: {
    accountId: string;
    gardenId: number;
    blockId: string;
}) {
    return `${INVENTORY_PREFIX}${accountId}:gardenBox:${gardenId.toString()}:${blockId}`;
}

function inventoryItemKey(
    item: Pick<InventoryItem, 'entityTypeName' | 'entityId'>,
) {
    return `${item.entityTypeName}-${item.entityId}`;
}

function normalizeGardenBoxInventoryItems(items: InventoryItemFields[]) {
    const totals = new Map<string, InventoryItemFields>();

    for (const item of items) {
        if (item.amount <= 0) {
            continue;
        }

        const key = inventoryItemKey(item);
        const existing = totals.get(key);
        totals.set(key, {
            entityTypeName: item.entityTypeName,
            entityId: item.entityId,
            amount: (existing?.amount ?? 0) + item.amount,
        });
    }

    return Array.from(totals.values());
}

function validateGardenBoxInventoryItems(items: InventoryItemFields[]) {
    const normalizedItems = normalizeGardenBoxInventoryItems(items);
    const nonBlockItem = normalizedItems.find(
        (item) => item.entityTypeName !== 'block',
    );
    if (nonBlockItem) {
        throw new GardenBoxInventoryLimitError(
            'Vrtna kutija može sadržavati samo blokove.',
        );
    }

    if (normalizedItems.length > GARDEN_BOX_BLOCK_STACK_LIMIT) {
        throw new GardenBoxInventoryLimitError(
            `Vrtna kutija može sadržavati najviše ${GARDEN_BOX_BLOCK_STACK_LIMIT.toString()} različitih blokova.`,
        );
    }

    const overfilledItem = normalizedItems.find(
        (item) => item.amount > GARDEN_BOX_BLOCK_STACK_SIZE,
    );
    if (overfilledItem) {
        throw new GardenBoxInventoryLimitError(
            `U vrtnoj kutiji može biti najviše ${GARDEN_BOX_BLOCK_STACK_SIZE.toString()} blokova iste vrste.`,
        );
    }
}

async function lockInventoryAggregate(aggregateId: string, db: DatabaseClient) {
    await db.execute(
        sql`select pg_advisory_xact_lock(hashtext(${aggregateId}));`,
    );
}

/**
 * Run account-inventory work while holding the same aggregate lock used by
 * checkout consumption. Acquire this lock before any cart-row locks so
 * normalization and consumption have one stable lock order.
 */
export async function withInventoryAccountTransaction<T>(
    accountId: string,
    callback: (db: TransactionClient) => Promise<T>,
    transaction?: TransactionClient,
) {
    const aggregateId = getInventoryAggregateId(accountId);
    const runInTransaction = async (db: TransactionClient) => {
        if (!isPgliteTestDatabase()) {
            await lockInventoryAggregate(aggregateId, db);
        }
        return callback(db);
    };
    const run = () =>
        transaction
            ? runInTransaction(transaction)
            : storage().transaction(runInTransaction);

    return isPgliteTestDatabase()
        ? withInventoryInProcessLock(aggregateId, run)
        : run();
}

/**
 * Serialize mutations for one physical GardenBox inventory aggregate. Callers
 * that also change garden placement must acquire this lock first, then pass
 * the same transaction to the garden placement lock.
 */
export async function withGardenBoxInventoryTransaction<T>(
    accountId: string,
    gardenId: number,
    blockId: string,
    callback: (db: GardenBoxInventoryTransaction) => Promise<T>,
    transaction?: GardenBoxInventoryTransaction,
) {
    const aggregateId = getGardenBoxInventoryAggregateId({
        accountId,
        gardenId,
        blockId,
    });
    const runInTransaction = async (db: GardenBoxInventoryTransaction) => {
        if (!isPgliteTestDatabase()) {
            await lockInventoryAggregate(aggregateId, db);
        }
        return withAccountDeletionFenceTransaction(accountId, callback, db);
    };
    const run = () =>
        transaction
            ? runInTransaction(transaction)
            : storage().transaction(runInTransaction);

    return isPgliteTestDatabase()
        ? withInventoryInProcessLock(aggregateId, run)
        : run();
}

async function getInventoryProjection(
    aggregateIds: string[],
    db: DatabaseClient = storage(),
    includeAdventPlacement = false,
) {
    if (aggregateIds.length === 0) {
        return { items: [], adventPlaceableEntityIds: new Set<string>() };
    }

    const inventoryEvents = await getAllEvents(
        [knownEventTypes.inventory.add, knownEventTypes.inventory.consume],
        aggregateIds,
        { db },
    );

    const totals = new Map<string, InventoryItem>();
    const adventStockEvents: {
        id: number;
        entityId: string;
        delta: number;
        source: string;
    }[] = [];

    for (const event of inventoryEvents) {
        const data = event.data as InventoryItemEventPayload | null;
        if (!data) continue;

        const key = inventoryItemKey(data);
        const existing = totals.get(key) ?? {
            entityTypeName: data.entityTypeName,
            entityId: data.entityId,
            amount: 0,
            updatedAt: event.createdAt,
        };

        const delta =
            event.type === knownEventTypes.inventory.consume
                ? -data.amount
                : data.amount;

        const amount = existing.amount + delta;
        totals.set(key, {
            ...existing,
            amount,
            updatedAt: event.createdAt,
        });

        if (includeAdventPlacement && data.entityTypeName === 'block') {
            adventStockEvents.push({
                id: event.id,
                entityId: data.entityId,
                delta,
                source: typeof data.source === 'string' ? data.source : '',
            });
        }
    }

    const adventStock = new Map<string, { total: number; eligible: number }>();
    // A transaction can begin before the grant and wait for its account lock.
    // PostgreSQL's default event timestamp is the begin time, so project causal
    // order from insert IDs instead of timestamps.
    for (const { entityId, delta, source } of adventStockEvents.sort(
        (a, b) => a.id - b.id,
    )) {
        const previous = adventStock.get(entityId) ?? { total: 0, eligible: 0 };
        const total = previous.total + delta;
        let eligible = previous.eligible;
        if (delta > 0 && advent2026GrantSource.test(source)) {
            eligible += delta;
        } else if (
            delta < 0 &&
            source.startsWith(advent2026PlacementSourcePrefix)
        ) {
            eligible += delta;
        }
        // A later ordinary grant cannot restore depleted Advent eligibility.
        adventStock.set(entityId, {
            total,
            eligible: Math.max(0, Math.min(total, eligible)),
        });
    }

    return {
        items: Array.from(totals.values()).filter((item) => item.amount > 0),
        adventPlaceableEntityIds: new Set(
            Array.from(adventStock)
                .filter(([, { eligible }]) => eligible > 0)
                .map(([entityId]) => entityId),
        ),
    };
}

async function getInventoryForAggregateIds(
    aggregateIds: string[],
    db: DatabaseClient,
) {
    return (await getInventoryProjection(aggregateIds, db)).items;
}

export function getInventoryWithAdventPlacement(
    accountId: string,
    db: DatabaseClient = storage(),
) {
    return getInventoryProjection(
        [getInventoryAggregateId(accountId)],
        db,
        true,
    );
}

export async function getAdventInventoryBlockPlacement(
    accountId: string,
    operationId: string,
    db: TransactionClient,
) {
    const event = await db.query.events.findFirst({
        columns: { data: true },
        where: and(
            eq(events.type, knownEventTypes.inventory.consume),
            eq(events.aggregateId, getInventoryAggregateId(accountId)),
            eq(
                sql<string>`${events.data}->>'source'`,
                `${advent2026PlacementSourcePrefix}${operationId}`,
            ),
        ),
    });
    if (!event) return null;

    return z
        .object({ adventPlacement: adventInventoryBlockPlacementSchema })
        .parse(event.data).adventPlacement;
}

/** Record the placement and consume its checked Advent unit in the same transaction. */
export async function recordAdventInventoryBlockPlacement(
    accountId: string,
    operationId: string,
    placement: AdventInventoryBlockPlacement,
    db: TransactionClient,
) {
    const payload = {
        entityTypeName: 'block',
        entityId: placement.entityId,
        amount: 1,
        source: `${advent2026PlacementSourcePrefix}${operationId}`,
        adventPlacement: placement,
    };
    await createEvent(
        knownEvents.inventory.consumedV1(
            getInventoryAggregateId(accountId),
            payload,
        ),
        db,
    );
}

function checkoutCartItemIdFromSource(source: string) {
    if (!source.startsWith(checkoutInventorySourcePrefix)) {
        return null;
    }
    const value = source.slice(checkoutInventorySourcePrefix.length);
    const cartItemId = Number(value);
    if (
        !Number.isSafeInteger(cartItemId) ||
        cartItemId <= 0 ||
        value !== cartItemId.toString()
    ) {
        throw new InventoryConsumptionSourceConflictError(
            source,
            'Checkout inventory consumption source has an invalid cart item id.',
        );
    }
    return cartItemId;
}

function checkoutInventoryConsumptionFromPayload(
    payload: InventoryItemEventPayload,
): CheckoutInventoryConsumption | null {
    if (typeof payload.source !== 'string') {
        return null;
    }
    const cartItemId = checkoutCartItemIdFromSource(payload.source);
    if (cartItemId === null) {
        return null;
    }
    if (
        payload.entityTypeName.length === 0 ||
        payload.entityId.length === 0 ||
        !Number.isSafeInteger(payload.amount) ||
        payload.amount <= 0
    ) {
        throw new InventoryConsumptionSourceConflictError(
            payload.source,
            'Checkout inventory consumption payload is malformed.',
        );
    }
    return {
        cartItemId,
        source: payload.source,
        entityTypeName: payload.entityTypeName,
        entityId: payload.entityId,
        amount: payload.amount,
    };
}

function parseCheckoutInventoryConsumption(
    data: unknown,
): CheckoutInventoryConsumption | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return null;
    }
    const payload = data as Record<string, unknown>;
    if (
        typeof payload.source !== 'string' ||
        !payload.source.startsWith(checkoutInventorySourcePrefix)
    ) {
        return null;
    }
    if (
        typeof payload.entityTypeName !== 'string' ||
        typeof payload.entityId !== 'string' ||
        typeof payload.amount !== 'number'
    ) {
        throw new InventoryConsumptionSourceConflictError(
            payload.source,
            'Checkout inventory consumption payload is malformed.',
        );
    }
    return checkoutInventoryConsumptionFromPayload({
        source: payload.source,
        entityTypeName: payload.entityTypeName,
        entityId: payload.entityId,
        amount: payload.amount,
    });
}

function assertMatchingCheckoutInventoryConsumption(
    existing: CheckoutInventoryConsumption,
    expected: CheckoutInventoryConsumption,
) {
    if (
        existing.cartItemId !== expected.cartItemId ||
        existing.entityTypeName !== expected.entityTypeName ||
        existing.entityId !== expected.entityId ||
        existing.amount !== expected.amount
    ) {
        throw new InventoryConsumptionSourceConflictError(
            expected.source,
            'Checkout inventory consumption source has conflicting item data.',
        );
    }
}

async function readCheckoutInventoryConsumptions(
    accountId: string,
    sources: readonly string[],
    db: DatabaseClient,
) {
    if (sources.length === 0) {
        return new Map<string, CheckoutInventoryConsumption>();
    }
    const consumptionEvents = await db.query.events.findMany({
        where: and(
            eq(events.type, knownEventTypes.inventory.consume),
            eq(events.aggregateId, getInventoryAggregateId(accountId)),
            inArray(sql<string>`${events.data}->>'source'`, [...sources]),
        ),
        orderBy: (events, { asc }) => [asc(events.id)],
    });
    const bySource = new Map<string, CheckoutInventoryConsumption>();
    for (const event of consumptionEvents) {
        const consumption = parseCheckoutInventoryConsumption(event.data);
        if (!consumption) {
            continue;
        }
        const existing = bySource.get(consumption.source);
        if (existing) {
            assertMatchingCheckoutInventoryConsumption(existing, consumption);
            throw new InventoryConsumptionSourceConflictError(
                consumption.source,
                'Checkout inventory consumption source has multiple events.',
            );
        }
        bySource.set(consumption.source, consumption);
    }
    return bySource;
}

export async function getCheckoutInventoryConsumptions(
    accountId: string,
    cartItemIds: readonly number[],
    db: DatabaseClient = storage(),
): Promise<CheckoutInventoryConsumption[]> {
    const requestedSources = new Set(
        cartItemIds.map((cartItemId) => {
            if (!Number.isSafeInteger(cartItemId) || cartItemId <= 0) {
                const source = `${checkoutInventorySourcePrefix}${cartItemId.toString()}`;
                throw new InventoryConsumptionSourceConflictError(
                    source,
                    'Checkout cart item id must be a positive safe integer.',
                );
            }
            return `${checkoutInventorySourcePrefix}${cartItemId.toString()}`;
        }),
    );
    if (requestedSources.size === 0) {
        return [];
    }

    const consumptions = await readCheckoutInventoryConsumptions(
        accountId,
        [...requestedSources],
        db,
    );
    return Array.from(consumptions.values()).filter((consumption) =>
        requestedSources.has(consumption.source),
    );
}

export async function getCheckoutInventorySnapshot(
    accountId: string,
    cartItemIds: readonly number[],
) {
    return withInventoryAccountTransaction(accountId, async (db) => {
        // Keep these reads ordered inside the locked transaction. Under READ
        // COMMITTED, the aggregate lock prevents checkout consumption from
        // committing between the balance and source projections.
        const inventory = await getInventory(accountId, db);
        const consumptions = await getCheckoutInventoryConsumptions(
            accountId,
            cartItemIds,
            db,
        );
        return { inventory, consumptions };
    });
}

async function consumeInventoryItemInTransaction(
    accountId: string,
    payload: InventoryItemEventPayload,
    db: DatabaseClient,
) {
    const expectedCheckoutConsumption =
        checkoutInventoryConsumptionFromPayload(payload);
    if (expectedCheckoutConsumption) {
        const existingConsumptions = await readCheckoutInventoryConsumptions(
            accountId,
            [expectedCheckoutConsumption.source],
            db,
        );
        const existing = existingConsumptions.get(
            expectedCheckoutConsumption.source,
        );
        if (existing) {
            assertMatchingCheckoutInventoryConsumption(
                existing,
                expectedCheckoutConsumption,
            );
            return;
        }
    }

    const inventory = await getInventoryForAggregateIds(
        [getInventoryAggregateId(accountId)],
        db,
    );
    const currentAmount =
        inventory.find(
            (item) =>
                item.entityTypeName === payload.entityTypeName &&
                item.entityId === payload.entityId,
        )?.amount ?? 0;

    if (currentAmount < payload.amount) {
        throw new Error('Nedovoljno predmeta u ruksaku');
    }

    await createEvent(
        knownEvents.inventory.consumedV1(
            getInventoryAggregateId(accountId),
            payload,
        ),
        db,
    );
}

export async function consumeInventoryItem(
    accountId: string,
    payload: InventoryItemEventPayload,
    db?: DatabaseClient,
) {
    if (db) {
        await consumeInventoryItemInTransaction(accountId, payload, db);
        return;
    }

    await withInventoryAccountTransaction(accountId, (transaction) =>
        consumeInventoryItemInTransaction(accountId, payload, transaction),
    );
}

export async function getInventory(
    accountId: string,
    db: DatabaseClient = storage(),
) {
    return getInventoryForAggregateIds(
        [getInventoryAggregateId(accountId)],
        db,
    );
}

export async function getGardenBoxInventory(
    accountId: string,
    gardenId: number,
    blockId: string,
    db: DatabaseClient = storage(),
) {
    return getInventoryForAggregateIds(
        [getGardenBoxInventoryAggregateId({ accountId, gardenId, blockId })],
        db,
    );
}

export async function addGardenBoxInventoryItem(
    accountId: string,
    gardenId: number,
    blockId: string,
    payload: InventoryItemEventPayload,
    db?: GardenBoxInventoryTransaction,
) {
    if (!db) {
        await withGardenBoxInventoryTransaction(
            accountId,
            gardenId,
            blockId,
            (tx) =>
                addGardenBoxInventoryItem(
                    accountId,
                    gardenId,
                    blockId,
                    payload,
                    tx,
                ),
        );
        return;
    }

    assertGardenBoxUnitPaidSunflowers(payload.paidSunflowers);
    const aggregateId = getGardenBoxInventoryAggregateId({
        accountId,
        gardenId,
        blockId,
    });
    await lockInventoryAggregate(aggregateId, db);
    const currentInventory = await getInventoryForAggregateIds(
        [aggregateId],
        db,
    );
    validateGardenBoxInventoryItems([...currentInventory, payload]);
    await assertGardenBoxCombinedCapacity(
        accountId,
        gardenId,
        blockId,
        [payload],
        db,
    );

    await createEvent(knownEvents.inventory.addedV1(aggregateId, payload), db);
}

export async function consumeGardenBoxInventoryItem(
    accountId: string,
    gardenId: number,
    blockId: string,
    payload: InventoryItemEventPayload,
    db?: GardenBoxInventoryTransaction,
) {
    if (!db) {
        await withGardenBoxInventoryTransaction(
            accountId,
            gardenId,
            blockId,
            (transaction) =>
                consumeGardenBoxInventoryItem(
                    accountId,
                    gardenId,
                    blockId,
                    payload,
                    transaction,
                ),
        );
        return;
    }

    assertGardenBoxUnitPaidSunflowers(payload.paidSunflowers);
    const aggregateId = getGardenBoxInventoryAggregateId({
        accountId,
        gardenId,
        blockId,
    });
    await lockInventoryAggregate(aggregateId, db);
    const inventory = await getInventoryForAggregateIds([aggregateId], db);
    const currentAmount =
        inventory.find(
            (item) =>
                item.entityTypeName === payload.entityTypeName &&
                item.entityId === payload.entityId,
        )?.amount ?? 0;

    if (currentAmount < payload.amount) {
        throw new GardenBoxInventoryInsufficientError(
            currentAmount,
            payload.amount,
        );
    }

    await createEvent(
        knownEvents.inventory.consumedV1(aggregateId, payload),
        db,
    );
}

const maximumGardenBoxUnitPaidSunflowers = 2_147_483_647;

function assertGardenBoxUnitPaidSunflowers(value: number | null | undefined) {
    if (
        value !== undefined &&
        value !== null &&
        (!Number.isSafeInteger(value) ||
            value < 0 ||
            value > maximumGardenBoxUnitPaidSunflowers)
    ) {
        throw new RangeError(
            'Garden box unit paid sunflowers must be a non-negative 32-bit integer',
        );
    }
}

function readGardenBoxUnitPaidSunflowers(value: unknown) {
    return typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= 0 &&
        value <= maximumGardenBoxUnitPaidSunflowers
        ? value
        : null;
}

function readGardenBoxUnitAmount(value: unknown) {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        ? value
        : 0;
}

export type GardenBoxBlockUnitPaidSunflowersInput = Readonly<{
    accountId: string;
    entityId: string;
    gardenBoxBlockId: string;
    gardenId: number;
}>;

/**
 * Decide the paid price that the next unit of one block type taken out of a
 * garden box carries. Box contents are fungible counts, so prices form a
 * pool: each stored unit adds its recorded paid price (unknown for older
 * events and for units without a price), and each unit taken out removes the
 * price it was given. A unit taken out with an unknown or missing price
 * removes an unknown unit first, otherwise the most expensive known unit, so
 * history can never make later units worth more.
 *
 * Returns the cheapest known price still in the box, or null when only
 * unknown units remain (the block then keeps the legacy refund rule). The
 * total refundable value of the units placed back never exceeds what was
 * recorded for the units stored. Call it after taking the box inventory lock
 * and pass the result to both `createGardenBlock` and
 * `consumeGardenBoxInventoryItem` in the same transaction.
 */
export async function getGardenBoxBlockUnitPaidSunflowers(
    {
        accountId,
        entityId,
        gardenBoxBlockId,
        gardenId,
    }: GardenBoxBlockUnitPaidSunflowersInput,
    db: DatabaseClient = storage(),
): Promise<number | null> {
    const inventoryEvents = await getAllEvents(
        [knownEventTypes.inventory.add, knownEventTypes.inventory.consume],
        [
            getGardenBoxInventoryAggregateId({
                accountId,
                gardenId,
                blockId: gardenBoxBlockId,
            }),
        ],
        { db },
    );
    const knownUnits = new Map<number, number>();
    let unknownUnits = 0;

    const removeKnownUnits = (price: number, amount: number) => {
        const available = knownUnits.get(price) ?? 0;
        const removed = Math.min(available, amount);
        if (available - removed > 0) {
            knownUnits.set(price, available - removed);
        } else {
            knownUnits.delete(price);
        }
        return amount - removed;
    };

    for (const event of inventoryEvents) {
        const data: unknown = event.data;
        if (!data || typeof data !== 'object') continue;
        const entityTypeName =
            'entityTypeName' in data ? data.entityTypeName : undefined;
        const eventEntityId = 'entityId' in data ? data.entityId : undefined;
        if (entityTypeName !== 'block' || eventEntityId !== entityId) continue;
        const amount = readGardenBoxUnitAmount(
            'amount' in data ? data.amount : undefined,
        );
        const price = readGardenBoxUnitPaidSunflowers(
            'paidSunflowers' in data ? data.paidSunflowers : undefined,
        );

        if (event.type === knownEventTypes.inventory.add) {
            if (price === null) {
                unknownUnits += amount;
            } else {
                knownUnits.set(price, (knownUnits.get(price) ?? 0) + amount);
            }
            continue;
        }

        let remaining =
            price === null ? amount : removeKnownUnits(price, amount);
        const fromUnknown = Math.min(unknownUnits, remaining);
        unknownUnits -= fromUnknown;
        remaining -= fromUnknown;
        while (remaining > 0 && knownUnits.size > 0) {
            remaining = removeKnownUnits(
                Math.max(...knownUnits.keys()),
                remaining,
            );
        }
    }

    return knownUnits.size > 0 ? Math.min(...knownUnits.keys()) : null;
}

export async function setGardenBoxInventory(
    accountId: string,
    gardenId: number,
    blockId: string,
    items: InventoryItemInput[],
) {
    const aggregateId = getGardenBoxInventoryAggregateId({
        accountId,
        gardenId,
        blockId,
    });
    const requestedTotals = new Map<string, InventoryItemInput>();

    for (const item of items) {
        if (item.amount <= 0) {
            continue;
        }

        const key = inventoryItemKey(item);
        const existing = requestedTotals.get(key);
        requestedTotals.set(key, {
            entityTypeName: item.entityTypeName,
            entityId: item.entityId,
            amount: (existing?.amount ?? 0) + item.amount,
        });
    }

    validateGardenBoxInventoryItems(Array.from(requestedTotals.values()));

    await withGardenBoxInventoryTransaction(
        accountId,
        gardenId,
        blockId,
        async (tx) => {
            const currentInventory = await getInventoryForAggregateIds(
                [aggregateId],
                tx,
            );
            const currentTotals = new Map(
                currentInventory.map((item) => [inventoryItemKey(item), item]),
            );
            const inventoryKeys = new Set([
                ...currentTotals.keys(),
                ...requestedTotals.keys(),
            ]);

            for (const key of inventoryKeys) {
                const current = currentTotals.get(key);
                const requested = requestedTotals.get(key);
                const currentAmount = current?.amount ?? 0;
                const requestedAmount = requested?.amount ?? 0;
                const delta = requestedAmount - currentAmount;

                if (delta > 0 && requested) {
                    await addGardenBoxInventoryItem(
                        accountId,
                        gardenId,
                        blockId,
                        {
                            entityTypeName: requested.entityTypeName,
                            entityId: requested.entityId,
                            amount: delta,
                            source: 'gardenBox:set',
                        },
                        tx,
                    );
                } else if (delta < 0 && current) {
                    await createEvent(
                        knownEvents.inventory.consumedV1(
                            getGardenBoxInventoryAggregateId({
                                accountId,
                                gardenId,
                                blockId,
                            }),
                            {
                                entityTypeName: current.entityTypeName,
                                entityId: current.entityId,
                                amount: Math.abs(delta),
                                source: 'gardenBox:set',
                            },
                        ),
                        tx,
                    );
                }
            }
        },
    );

    return getGardenBoxInventory(accountId, gardenId, blockId);
}

export async function getLastInventoryUpdate(accountId: string) {
    const aggregateId = getInventoryAggregateId(accountId);
    const [latestEvent] = await storage().query.events.findMany({
        where: and(
            eq(events.aggregateId, aggregateId),
            gte(events.createdAt, new Date('2024-01-01')),
        ),
        orderBy: (events, { desc }) => [desc(events.createdAt)],
        limit: 1,
    });

    return latestEvent?.createdAt ?? null;
}
