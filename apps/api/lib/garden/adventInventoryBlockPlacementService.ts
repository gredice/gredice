import {
    advent2026GiftBoxVariant,
    adventTreeBlockName,
    isAdventGiftBoxBlockName,
} from '@gredice/js/adventGiftBoxes';
import { getDefaultGardenBlockRotation } from '@gredice/js/gardenBlockDefaultRotation';
import {
    AccountDeletionInProgressError,
    AccountNotFoundError,
    createGardenBlock,
    createGardenStack,
    type GardenPlacementTransaction,
    getAdventInventoryBlockPlacement,
    getGardenMutationAuthorityForUpdate,
    getGardenPlacementSnapshotForUpdate,
    getInventoryWithAdventPlacement,
    recordAdventInventoryBlockPlacement,
    updateGardenStack,
    withAccountDeletionFenceTransaction,
    withGardenPlacementTransaction,
    withInventoryAccountTransaction,
} from '@gredice/storage';
import { getBlockData } from '../blocks/blockDataService';
import { resolveGardenBlockPlacement } from './blockPlacementService';
import { settleGardenEconomicMutationDependency } from './gardenEconomicMutationDependency';

type AdventPlacementCommand = {
    accountId: string;
    gardenId: number;
    entityId: string;
    operationId: string;
};

function failure<Status extends 400 | 404 | 409 | 503>(
    status: Status,
    code: string,
    error: string,
) {
    return { ok: false, code, error, status } as const;
}

const gardenNotFound = failure(404, 'GARDEN_NOT_FOUND', 'Vrt nije pronađen.');

function success({
    blockId,
    entityId,
    position,
}: {
    blockId: string;
    entityId: string;
    position: { x: number; y: number };
}) {
    return {
        ok: true,
        id: blockId,
        position,
        item: { entityTypeName: 'block', entityId, amount: 1 },
    } as const;
}

export function isAdventInventoryPlaceableBlock(name: string | undefined) {
    return (
        name !== undefined &&
        (name === adventTreeBlockName || isAdventGiftBoxBlockName(name))
    );
}

async function placeInventoryRewardUnderLock(
    { accountId, gardenId, entityId, operationId }: AdventPlacementCommand,
    blockDataResult: PromiseSettledResult<
        Awaited<ReturnType<typeof getBlockData>>
    >,
    tx: GardenPlacementTransaction,
) {
    const authority = await getGardenMutationAuthorityForUpdate(gardenId, tx);
    if (authority?.accountId !== accountId || authority.isSandbox) {
        return gardenNotFound;
    }

    const previous = await getAdventInventoryBlockPlacement(
        accountId,
        operationId,
        tx,
    );
    if (previous) {
        return previous.gardenId === gardenId && previous.entityId === entityId
            ? success(previous)
            : failure(
                  409,
                  'OPERATION_CONFLICT',
                  'Ovaj zahtjev za postavljanje već je iskorišten.',
              );
    }
    if (authority.isDeleted) return gardenNotFound;
    if (blockDataResult.status === 'rejected') {
        return failure(
            503,
            'BLOCK_DIRECTORY_UNAVAILABLE',
            'Podaci o predmetima u vrtu trenutno nisu dostupni.',
        );
    }

    const blockData = blockDataResult.value;
    const blockName = blockData.find(
        (candidate) => candidate.id.toString() === entityId,
    )?.information.name;
    if (!blockName || !isAdventInventoryPlaceableBlock(blockName)) {
        return failure(
            404,
            'BLOCK_NOT_FOUND',
            'Adventski predmet nije pronađen.',
        );
    }
    const { adventPlaceableEntityIds } = await getInventoryWithAdventPlacement(
        accountId,
        tx,
    );
    if (!adventPlaceableEntityIds.has(entityId)) {
        return failure(
            409,
            'ADVENT_INVENTORY_INSUFFICIENT',
            'Adventski predmet više nije dostupan u ruksaku.',
        );
    }

    const snapshot = await getGardenPlacementSnapshotForUpdate(gardenId, tx);
    if (!snapshot) return gardenNotFound;
    const placement = resolveGardenBlockPlacement({
        blockName,
        stacks: [...snapshot.stacks],
        blockNameById: new Map(
            snapshot.blocks.map(({ id, name }) => [id, name]),
        ),
        blockRotationById: new Map(
            snapshot.blocks.map(({ id, rotation }) => [id, rotation]),
        ),
        blockDataByName: new Map(
            blockData.map((block) => [block.information.name, block]),
        ),
    });
    if (!placement.valid) {
        return failure(400, 'BLOCK_PLACEMENT_INVALID', placement.error);
    }

    const { existingBlocks, x, y } = placement.placement;
    const position = { x, y };
    if (
        !snapshot.stacks.some(
            (stack) => stack.positionX === x && stack.positionY === y,
        )
    ) {
        await createGardenStack(gardenId, position, tx);
    }
    const blockId = await createGardenBlock(
        gardenId,
        blockName,
        isAdventGiftBoxBlockName(blockName) ? advent2026GiftBoxVariant : null,
        tx,
        {
            paidSunflowers: 0,
            rotation: getDefaultGardenBlockRotation(blockName),
        },
    );
    await updateGardenStack(
        gardenId,
        {
            ...position,
            blocks: [...existingBlocks, blockId],
        },
        tx,
    );
    const receipt = { blockId, entityId, gardenId, position };
    await recordAdventInventoryBlockPlacement(
        accountId,
        operationId,
        receipt,
        tx,
    );
    return success(receipt);
}

export async function placeAdventInventoryBlockForAccount(
    command: AdventPlacementCommand,
    loadBlockData = getBlockData,
) {
    const { accountId, gardenId } = command;
    const blockDataResult =
        await settleGardenEconomicMutationDependency(loadBlockData);

    try {
        return await withInventoryAccountTransaction(accountId, (inventoryTx) =>
            withAccountDeletionFenceTransaction(
                accountId,
                (accountTx) =>
                    withGardenPlacementTransaction(
                        gardenId,
                        (tx) =>
                            placeInventoryRewardUnderLock(
                                command,
                                blockDataResult,
                                tx,
                            ),
                        accountTx,
                    ),
                inventoryTx,
            ),
        );
    } catch (error) {
        if (error instanceof AccountNotFoundError) return gardenNotFound;
        if (error instanceof AccountDeletionInProgressError) {
            return failure(409, 'ACCOUNT_DELETION_IN_PROGRESS', error.message);
        }
        throw error;
    }
}
