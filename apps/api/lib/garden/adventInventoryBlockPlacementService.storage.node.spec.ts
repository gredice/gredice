import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlockData } from '@gredice/directory-types';
import {
    advent2026GiftBoxVariant,
    adventTreeBlockName,
    adventTreeEntityId,
} from '@gredice/js/adventGiftBoxes';
import {
    addInventoryItem,
    createAccount,
    createEvent,
    createGardenBlock,
    createGardenStack,
    getGardenBlock,
    getGardenStacks,
    getInventoryAggregateId,
    getInventoryWithAdventPlacement,
    knownEvents,
    updateGardenStack,
} from '@gredice/storage';
import {
    createTestGarden,
    ensureFarmId,
} from '../../../../packages/storage/tests/helpers/testHelpers';
import { placeAdventInventoryBlockForAccount } from './adventInventoryBlockPlacementService';

const storageIntegrationEnabled =
    process.env.TEST_ENV === '1' && Boolean(process.env.POSTGRES_URL);
const giftEntityId = '389';
const giftName = 'GiftBox_RedWhite';

function directoryBlock(id: number, name: string): BlockData {
    return {
        id,
        entityType: { id: 8, name: 'block', label: 'Blok' },
        slug: name.toLowerCase(),
        information: {
            name,
            label: name,
            shortDescription: name,
            fullDescription: name,
        },
        attributes: {
            height: 1,
            stackable: true,
            type: 'decoration',
            nightOnlyPurchase: false,
        },
        prices: { sunflowers: 100 },
        functions: { raisedBed: false, recycler: false },
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
    };
}

const loadBlockData = async () => [
    directoryBlock(1, 'Block_Grass'),
    directoryBlock(Number(giftEntityId), giftName),
    directoryBlock(Number(adventTreeEntityId), adventTreeBlockName),
];

async function fixture() {
    const accountId = await createAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const groundBlockId = await createGardenBlock(gardenId, 'Block_Grass');
    await createGardenStack(gardenId, { x: 0, y: 0 });
    await updateGardenStack(gardenId, { x: 0, y: 0, blocks: [groundBlockId] });
    return { accountId, gardenId };
}

function inventoryItem(entityId: string, source: string) {
    return { entityTypeName: 'block', entityId, amount: 1, source };
}

test('places only available 2026 items and atomically replays the original gift placement', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const owned = await fixture();
    const unrelatedGarden = await fixture();
    const command = {
        ...owned,
        entityId: giftEntityId,
        operationId: 'place-gift',
    };
    await addInventoryItem(
        owned.accountId,
        inventoryItem(giftEntityId, 'ordinary'),
    );
    await addInventoryItem(
        owned.accountId,
        inventoryItem(giftEntityId, 'advent:calendar-2026:2'),
    );
    await addInventoryItem(
        owned.accountId,
        inventoryItem(adventTreeEntityId, 'advent:calendar-2026:1'),
    );

    const denied = await placeAdventInventoryBlockForAccount(
        { ...command, gardenId: unrelatedGarden.gardenId },
        loadBlockData,
    );
    assert.equal(!denied.ok && denied.code, 'GARDEN_NOT_FOUND');

    const results = await Promise.all([
        placeAdventInventoryBlockForAccount(command, loadBlockData),
        placeAdventInventoryBlockForAccount(
            { ...command, operationId: 'competing-placement' },
            loadBlockData,
        ),
    ]);
    const winner = results.find((result) => result.ok);
    assert.ok(winner?.ok);
    assert.equal(results.filter((result) => result.ok).length, 1);
    const deniedOther = results.find((result) => !result.ok);
    assert.equal(deniedOther?.code, 'ADVENT_INVENTORY_INSUFFICIENT');

    const winnerCommand = results[0]?.ok
        ? command
        : { ...command, operationId: 'competing-placement' };
    assert.deepEqual(
        await placeAdventInventoryBlockForAccount(winnerCommand, async () => {
            throw new Error('Directory unavailable during retry');
        }),
        winner,
    );
    const conflict = await placeAdventInventoryBlockForAccount(
        { ...winnerCommand, entityId: adventTreeEntityId },
        loadBlockData,
    );
    assert.equal(!conflict.ok && conflict.code, 'OPERATION_CONFLICT');

    const box = await getGardenBlock(owned.gardenId, winner.id);
    assert.equal(box?.name, giftName);
    assert.equal(box?.variant, advent2026GiftBoxVariant);
    assert.equal(box?.paidSunflowers, 0);
    assert.ok(
        (await getGardenStacks(owned.gardenId)).some((stack) =>
            stack.blocks.includes(winner.id),
        ),
    );
    const remaining = await getInventoryWithAdventPlacement(owned.accountId);
    assert.equal(
        remaining.items.find(({ entityId }) => entityId === giftEntityId)
            ?.amount,
        1,
    );
    assert.deepEqual(
        [...remaining.adventPlaceableEntityIds],
        [adventTreeEntityId],
    );

    const tree = await placeAdventInventoryBlockForAccount(
        { ...command, entityId: adventTreeEntityId, operationId: 'place-tree' },
        loadBlockData,
    );
    assert.ok(tree.ok);
    assert.equal(
        (await getGardenBlock(owned.gardenId, tree.id))?.variant,
        null,
    );

    const sameOperationInOtherAccount = {
        ...winnerCommand,
        ...unrelatedGarden,
    };
    const otherWithoutStock = await placeAdventInventoryBlockForAccount(
        sameOperationInOtherAccount,
        loadBlockData,
    );
    assert.equal(
        !otherWithoutStock.ok && otherWithoutStock.code,
        'ADVENT_INVENTORY_INSUFFICIENT',
    );
    await addInventoryItem(
        unrelatedGarden.accountId,
        inventoryItem(giftEntityId, 'advent:calendar-2026:2'),
    );
    const otherPlacement = await placeAdventInventoryBlockForAccount(
        sameOperationInOtherAccount,
        loadBlockData,
    );
    assert.ok(otherPlacement.ok);
    assert.notEqual(otherPlacement.id, winner.id);
});

test('unrelated stock cannot create placement eligibility after an Advent unit is depleted', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const owned = await fixture();
    await addInventoryItem(
        owned.accountId,
        inventoryItem(giftEntityId, 'advent:calendar-2026:24'),
    );
    // A transaction that began before the grant can consume it after it
    // obtains the lock. Its default timestamp then predates the grant.
    await createEvent({
        ...knownEvents.inventory.consumedV1(
            getInventoryAggregateId(owned.accountId),
            inventoryItem(giftEntityId, 'ordinary-consumption'),
        ),
        createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    await addInventoryItem(
        owned.accountId,
        inventoryItem(giftEntityId, 'ordinary'),
    );
    const inventory = await getInventoryWithAdventPlacement(owned.accountId);
    assert.equal(inventory.items[0]?.amount, 1);
    assert.equal(inventory.adventPlaceableEntityIds.size, 0);
    const response = await placeAdventInventoryBlockForAccount(
        { ...owned, entityId: giftEntityId, operationId: 'not-an-advent-gift' },
        loadBlockData,
    );
    assert.equal(
        !response.ok && response.code,
        'ADVENT_INVENTORY_INSUFFICIENT',
    );
});
