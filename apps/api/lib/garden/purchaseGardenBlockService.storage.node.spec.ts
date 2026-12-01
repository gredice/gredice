import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { BlockData } from '@gredice/directory-types';
import {
    createAccount,
    createGardenBlock,
    createGardenStack,
    createRaisedBedInTransaction,
    createSandboxGarden,
    earnSunflowersOnce,
    type GardenPlacementTransaction,
    getGarden,
    getGardenBlocks,
    getGardenMutationAuthorityForUpdate,
    getGardenMutationOperationReceipt,
    getGardenPlacementSnapshotForUpdate,
    getSunflowers,
    softDeleteGardenOnce,
    spendSunflowersBatch,
    updateGardenStack,
    withAccountDeletionFenceTransaction,
    withGardenMutationOperation,
    withGardenPlacementTransaction,
    withSunflowerAccountTransaction,
} from '@gredice/storage';
import {
    createTestGarden,
    ensureFarmId,
} from '../../../../packages/storage/tests/helpers/testHelpers';
import { resolveGardenBlockPlacement } from './blockPlacementService';
import {
    createPurchaseGardenBlockService,
    type PurchaseGardenBlockDependencies,
} from './purchaseGardenBlockService';

const storageIntegrationEnabled =
    process.env.TEST_ENV === '1' && Boolean(process.env.POSTGRES_URL);
const timestamp = '2026-08-30T00:00:00.000Z';

function directoryBlock(id: number, name: string, price: number): BlockData {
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
            stackable: name === 'Block_Grass',
            type: name === 'Block_Grass' ? 'terrain' : 'decoration',
            nightOnlyPurchase: false,
        },
        prices: { sunflowers: price },
        functions: { raisedBed: name === 'Raised_Bed', recycler: false },
        createdAt: timestamp,
        updatedAt: timestamp,
    };
}

const lemonadeStand = directoryBlock(3, 'LemonadeStand', 10);
const blockData = [
    directoryBlock(1, 'Block_Grass', 0),
    directoryBlock(2, 'Raised_Bed', 75),
    {
        ...lemonadeStand,
        attributes: { ...lemonadeStand.attributes, spanWidth: 3, spanDepth: 2 },
    },
];

function integrationService(controls: { failAfterDebit: boolean }) {
    const dependencies: PurchaseGardenBlockDependencies<GardenPlacementTransaction> =
        {
            bustScheduleCache: async () => {},
            createAppearanceVariant: () => undefined,
            createGardenBlock: (
                gardenId,
                blockName,
                variant,
                transaction,
                paidSunflowers,
                rotation,
            ) =>
                createGardenBlock(gardenId, blockName, variant, transaction, {
                    paidSunflowers,
                    rotation,
                }),
            createGardenStack,
            createRaisedBedInTransaction: (input, transaction) =>
                createRaisedBedInTransaction(input, transaction),
            debitSunflowers: async (accountId, amount, reason, transaction) => {
                await spendSunflowersBatch(
                    accountId,
                    [{ amount, reason }],
                    transaction,
                );
                if (controls.failAfterDebit) {
                    throw new Error('Injected failure after real debit');
                }
            },
            getBlockData: async () => blockData,
            getGardenLocation: async () => null,
            getGardenMutationAuthorityForUpdate,
            getGardenPlacementSnapshotForUpdate,
            isBlockPurchaseAvailableNow: () => true,
            now: () => new Date('2026-08-30T23:00:00.000Z'),
            random: () => 0.25,
            resolveGardenBlockPlacement,
            updateGardenStack,
            withAccountDeletionFenceTransaction,
            withGardenMutationOperation: (input, callback, transaction) =>
                withGardenMutationOperation(input, callback, transaction),
            withGardenPlacementTransaction,
            withSunflowerAccountTransaction: (accountId, callback) =>
                withSunflowerAccountTransaction(accountId, callback),
        };
    return createPurchaseGardenBlockService(dependencies);
}

async function fixture(options: { sandbox?: boolean } = {}) {
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = options.sandbox
        ? await createSandboxGarden({ accountId })
        : await createTestGarden({ accountId, farmId });
    const groundId = await createGardenBlock(gardenId, 'Block_Grass');
    await createGardenStack(gardenId, { x: 0, y: 0 });
    await updateGardenStack(gardenId, {
        blocks: [groundId],
        x: 0,
        y: 0,
    });
    await earnSunflowersOnce(
        accountId,
        500,
        `test:block-purchase:${randomUUID()}`,
    );
    return { accountId, gardenId, groundId };
}

test('real sandbox purchase creates its isolated raised-bed projection without currency effects', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId, groundId } = await fixture({ sandbox: true });
    const operationId = randomUUID();
    const service = integrationService({ failAfterDebit: false });
    const beforeBalance = await getSunflowers(accountId);

    const result = await service({
        accountId,
        blockName: 'Raised_Bed',
        expectedExistingBlocks: [groundId],
        gardenId,
        operationId,
        position: { x: 0, y: 0 },
    });

    assert.equal(result.ok, true);
    assert.equal(
        (await getGarden(gardenId))?.raisedBeds[0]?.orientation,
        'vertical',
    );
    assert.equal(await getSunflowers(accountId), beforeBalance);
    assert.equal((await getGardenBlocks(gardenId)).length, 2);
    assert.ok(
        await getGardenMutationOperationReceipt({ gardenId, operationId }),
    );
});

test('real purchase transaction persists one raised bed and replays without a second debit', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId, groundId } = await fixture();
    const operationId = randomUUID();
    const service = integrationService({ failAfterDebit: false });
    const beforeBalance = await getSunflowers(accountId);
    const command = {
        accountId,
        blockName: 'Raised_Bed',
        expectedExistingBlocks: [groundId],
        gardenId,
        operationId,
        position: { x: 0, y: 0 },
    } as const;

    const first = await service(command);
    assert.equal(first.ok, true);
    assert.equal((await getGarden(gardenId))?.raisedBeds.length, 1);
    await withGardenPlacementTransaction(gardenId, (transaction) =>
        softDeleteGardenOnce(gardenId, transaction),
    );
    const replay = await service(command);

    assert.equal(replay.ok && replay.replayed, true);
    assert.equal(await getSunflowers(accountId), beforeBalance - 75);
    assert.equal((await getGardenBlocks(gardenId)).length, 2);
    assert.ok(
        await getGardenMutationOperationReceipt({
            gardenId,
            operationId,
        }),
    );
});

test('real purchase transaction rolls block, stack, raised bed, debit, and receipt back together', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId, groundId } = await fixture();
    const operationId = randomUUID();
    const service = integrationService({ failAfterDebit: true });
    const beforeBalance = await getSunflowers(accountId);

    const result = await service({
        accountId,
        blockName: 'Raised_Bed',
        expectedExistingBlocks: [groundId],
        gardenId,
        operationId,
        position: { x: 0, y: 0 },
    });

    assert.equal(!result.ok && result.code, 'OPERATION_FAILED');
    assert.equal(await getSunflowers(accountId), beforeBalance);
    assert.deepEqual(
        (await getGardenBlocks(gardenId)).map((block) => block.id),
        [groundId],
    );
    assert.equal((await getGarden(gardenId))?.raisedBeds.length, 0);
    assert.equal(
        await getGardenMutationOperationReceipt({
            gardenId,
            operationId,
        }),
        null,
    );
});

async function placeFixtureBlock(
    gardenId: number,
    name: string,
    position: { x: number; y: number },
) {
    const id = await createGardenBlock(gardenId, name);
    await createGardenStack(gardenId, position);
    await updateGardenStack(gardenId, { ...position, blocks: [id] });
}

test('rotated purchase persists the chosen footprint and replays only the same rotation', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId } = await fixture();
    const service = integrationService({ failAfterDebit: false });
    // This would overlap the facing-0 footprint but is clear of the final turn.
    await placeFixtureBlock(gardenId, 'Block_Grass', { x: 7, y: 5 });
    const position = { x: 5, y: 5 };
    const command = {
        accountId,
        gardenId,
        blockName: 'LemonadeStand',
        operationId: randomUUID(),
        position,
        rotation: 1,
    };

    const before = await getSunflowers(accountId);
    const first = await service(command);
    assert.ok(first.ok);
    assert.deepEqual(first.position, position);
    const blocks = await getGardenBlocks(gardenId);
    assert.equal(
        blocks.find((block) => block.id === first.blockId)?.rotation,
        1,
    );
    assert.equal(await getSunflowers(accountId), before - 10);

    assert.deepEqual(await service(command), { ...first, replayed: true });
    const changed = await service({ ...command, rotation: -1 });
    assert.ok(!changed.ok);
    assert.equal(changed.status, 409);
    assert.equal(changed.code, 'OPERATION_CONFLICT');
    assert.equal((await getGardenBlocks(gardenId)).length, blocks.length);
    assert.equal(await getSunflowers(accountId), before - 10);
});

test('rotated footprint conflict returns 409 and leaves the ledger, blocks and receipt unchanged', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId } = await fixture();
    await placeFixtureBlock(gardenId, 'Block_Grass', { x: 5, y: 7 });
    const before = await getSunflowers(accountId);
    const blocksBefore = await getGardenBlocks(gardenId);
    const operationId = randomUUID();
    const result = await integrationService({ failAfterDebit: false })({
        accountId,
        gardenId,
        blockName: 'LemonadeStand',
        operationId,
        position: { x: 5, y: 5 },
        rotation: 1,
    });

    assert.ok(!result.ok);
    assert.equal(result.status, 409);
    assert.equal(result.code, 'ROTATED_BLOCK_PLACEMENT_REJECTED');
    assert.equal(await getSunflowers(accountId), before);
    assert.deepEqual(await getGardenBlocks(gardenId), blocksBefore);
    assert.ok(
        !(await getGardenMutationOperationReceipt({ gardenId, operationId })),
    );
});

test('only stacked blocks need catalogue entries for a rotated purchase', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId } = await fixture();
    const service = integrationService({ failAfterDebit: false });
    const retiredBlock = await createGardenBlock(gardenId, 'RetiredBlock');
    const position = { x: 5, y: 5 };
    const command = {
        accountId,
        gardenId,
        blockName: 'LemonadeStand',
        operationId: randomUUID(),
        position,
        rotation: 1,
    };

    const before = await getSunflowers(accountId);
    const first = await service(command);
    assert.ok(first.ok);

    const retiredPosition = { x: 10, y: 10 };
    await createGardenStack(gardenId, retiredPosition);
    await updateGardenStack(gardenId, {
        ...retiredPosition,
        blocks: [retiredBlock],
    });

    assert.deepEqual(await service(command), { ...first, replayed: true });

    const operationId = randomUUID();
    const blocksBefore = await getGardenBlocks(gardenId);
    const rejected = await service({
        ...command,
        operationId,
        position: { x: 20, y: 20 },
    });

    assert.ok(!rejected.ok);
    assert.equal(rejected.status, 404);
    assert.equal(rejected.code, 'ROTATED_BLOCK_PLACEMENT_REJECTED');
    assert.deepEqual(await getGardenBlocks(gardenId), blocksBefore);
    assert.equal(await getSunflowers(accountId), before - 10);
    assert.equal(
        await getGardenMutationOperationReceipt({ gardenId, operationId }),
        null,
    );
});

test('overlapping existing stands elsewhere do not block a rotated purchase', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId } = await fixture();
    await placeFixtureBlock(gardenId, 'LemonadeStand', { x: 10, y: 10 });
    await placeFixtureBlock(gardenId, 'LemonadeStand', { x: 11, y: 10 });
    const before = await getSunflowers(accountId);
    const result = await integrationService({ failAfterDebit: false })({
        accountId,
        gardenId,
        blockName: 'LemonadeStand',
        operationId: randomUUID(),
        position: { x: 5, y: 5 },
        rotation: -1,
    });

    assert.ok(result.ok);
    assert.equal(await getSunflowers(accountId), before - 10);
    const blocks = await getGardenBlocks(gardenId);
    assert.equal(
        blocks.find((block) => block.id === result.blockId)?.rotation,
        -1,
    );
});

test('a rotated raised-bed purchase creates the matching planting orientation', {
    skip: !storageIntegrationEnabled,
}, async () => {
    const { accountId, gardenId, groundId } = await fixture();
    const result = await integrationService({ failAfterDebit: false })({
        accountId,
        gardenId,
        blockName: 'Raised_Bed',
        operationId: randomUUID(),
        expectedExistingBlocks: [groundId],
        position: { x: 0, y: 0 },
        rotation: 2,
    });

    assert.ok(result.ok);
    assert.equal(
        (await getGarden(gardenId))?.raisedBeds[0]?.orientation,
        'horizontal',
    );
});
