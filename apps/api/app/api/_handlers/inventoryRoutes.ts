import {
    type EntityStandardized,
    getEntitiesFormatted,
    getGarden,
    getGardenBlock,
    getGardenBoxBlocksForAccount,
    getGardenBoxInventory,
    getGardenBoxStoredPackUnits,
    getInventoryWithAdventPlacement,
    type InventoryItem,
    neonPoolErrorDetails,
} from '@gredice/storage';
import { z } from 'zod';
import { authSecurity } from '../../../lib/docs/security';
import {
    isAdventInventoryPlaceableBlock,
    placeAdventInventoryBlockForAccount,
} from '../../../lib/garden/adventInventoryBlockPlacementService';
import {
    gardenBoxBlockPlacementBodySchema,
    resolveGardenBoxBlockPlacementOperationId,
} from '../../../lib/garden/gardenBoxBlockPlacementSchemas';
import { placeGardenBoxBlockForAccount } from '../../../lib/garden/gardenBoxBlockPlacementService';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';

import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';

const route = defineApiRoute<{ Variables: AuthVariables }>();

const gardenBoxInventoryParamsSchema = z.object({
    gardenId: z.coerce.number().int().positive(),
    blockId: z.string().trim().min(1).max(128),
});

const gardenBoxInventoryBlockPlacementParamsSchema =
    gardenBoxInventoryParamsSchema.extend({
        entityId: z.string().trim().min(1).max(100),
    });

const adventInventoryBlockPlacementParamsSchema = z.object({
    gardenId: z.coerce.number().int().positive().max(2_147_483_647),
    entityId: z.string().regex(/^[1-9]\d{0,9}$/),
});

const adventInventoryBlockPlacementBodySchema = z
    .object({
        operationId: z
            .string()
            .min(1)
            .max(96)
            .refine((value) => value.trim() === value),
    })
    .strict();

type EnrichedInventoryItem = InventoryItem & {
    name?: string;
    image?: string;
};

async function enrichInventoryItems(
    inventories: InventoryItem[][],
): Promise<EnrichedInventoryItem[][]> {
    const allItems = inventories.flat();
    const entityTypeNames = Array.from(
        new Set(allItems.map((item) => item.entityTypeName)),
    );
    if (entityTypeNames.length === 0) {
        return inventories.map(() => []);
    }

    const entitiesData = await Promise.all(
        entityTypeNames.map(getEntitiesFormatted<EntityStandardized>),
    );
    const entitiesByType = entityTypeNames.reduce(
        (acc, type, index) => {
            acc[type] = entitiesData[index] ?? [];
            return acc;
        },
        {} as Record<string, EntityStandardized[]>,
    );

    return inventories.map((inventory) =>
        inventory.map((item) => {
            const entity = (entitiesByType[item.entityTypeName] ?? []).find(
                (entity) =>
                    (entity as { id?: string | number }).id?.toString() ===
                    item.entityId,
            );

            return {
                ...item,
                name: entity?.information?.name ?? entity?.information?.label,
                image: (entity as { image?: { cover?: { url?: string } } })
                    ?.image?.cover?.url,
            };
        }),
    );
}

const inventoryItemSchema = {
    type: 'object',
    required: ['entityId', 'entityTypeName', 'amount'],
    properties: {
        entityId: { type: 'string' },
        entityTypeName: { type: 'string' },
        amount: { type: 'integer' },
        name: { type: 'string' },
    },
};

function inventoryPage<
    T extends Pick<InventoryItem, 'entityTypeName' | 'entityId'>,
>(
    items: T[],
    { cursor, limit }: { cursor?: string; limit: number },
    scope: string,
    getKey: (item: T) => string = (item) =>
        JSON.stringify([item.entityTypeName, item.entityId]),
) {
    const codec = cursorCodec(scope, z.string().min(1));
    const boundary = cursor === undefined ? undefined : codec.decode(cursor);
    const matching = items
        .map((item) => ({ item, key: getKey(item) }))
        .filter(({ key }) => boundary === undefined || key > boundary)
        .sort((left, right) =>
            left.key < right.key ? -1 : Number(left.key > right.key),
        );
    const page = cursorPage(matching, limit, ({ key }) => codec.encode(key));
    return {
        items: page.items.map(({ item }) => item),
        nextCursor: page.nextCursor,
    };
}

async function getGardenBoxForAccount(
    accountId: string,
    gardenId: number,
    blockId: string,
) {
    const [garden, block] = await Promise.all([
        getGarden(gardenId),
        getGardenBlock(gardenId, blockId),
    ]);

    if (
        !garden ||
        garden.accountId !== accountId ||
        block?.name !== 'GardenBox'
    ) {
        return null;
    }

    return {
        blockId: block.id,
        gardenId,
        gardenName: garden.name,
    };
}

const app = {
    getRoot: route(
        '/',
        describeRoute({
            description:
                'Get account inventory and inventory stored in garden boxes for the current account.',
            security: authSecurity,
            tags: ['Inventory'],
            responses: paginationResponse(inventoryItemSchema, {
                gardenBoxes: {
                    type: 'array',
                    items: { type: 'object' },
                    description:
                        'Garden box snapshot, included on the first inventory page.',
                },
            }),
        }),
        authValidator(['user', 'admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const query = context.req.valid('query');
            const { accountId } = context.get('authContext');
            const { items: inventory, adventPlaceableEntityIds } =
                await getInventoryWithAdventPlacement(accountId);
            const page = inventoryPage(
                inventory,
                query,
                JSON.stringify(['account-inventory', accountId]),
            );
            const gardenBoxes =
                query.cursor === undefined
                    ? await getGardenBoxBlocksForAccount(accountId)
                    : [];
            const gardenBoxInventories = await Promise.all(
                gardenBoxes.map((gardenBox) =>
                    getGardenBoxInventory(
                        accountId,
                        gardenBox.gardenId,
                        gardenBox.blockId,
                    ),
                ),
            );
            const storedPackItems = await Promise.all(
                gardenBoxes.map((box) =>
                    getGardenBoxStoredPackUnits(
                        accountId,
                        box.gardenId,
                        box.blockId,
                    ),
                ),
            );
            const [items, ...gardenBoxItems] = await enrichInventoryItems([
                page.items,
                ...gardenBoxInventories,
            ]);

            return context.json({
                nextCursor: page.nextCursor,
                items: (items ?? []).map((item) => ({
                    ...item,
                    adventPlaceable:
                        item.entityTypeName === 'block' &&
                        adventPlaceableEntityIds.has(item.entityId) &&
                        isAdventInventoryPlaceableBlock(item.name)
                            ? true
                            : undefined,
                })),
                gardenBoxes: gardenBoxes.map((gardenBox, index) => ({
                    ...gardenBox,
                    items: [
                        ...(gardenBoxItems[index] ?? []),
                        ...(storedPackItems[index] ?? []).map((unit) => ({
                            entityTypeName: 'block',
                            entityId: unit.entityId,
                            amount: 1,
                            name: unit.modelName,
                            packUnit: {
                                purchaseId: unit.purchaseId,
                                lineId: unit.lineId,
                                unitOrdinal: unit.unitOrdinal,
                            },
                            blockId: unit.blockId,
                            variant: unit.variant,
                        })),
                    ],
                })),
            });
        },
    ),
    getGardenBoxesByGardenIdByBlockId: route(
        '/garden-boxes/:gardenId/:blockId',
        describeRoute({
            description:
                'Get inventory stored in one garden box owned by the current account.',
            security: authSecurity,
            tags: ['Inventory'],
            responses: {
                ...paginationResponse(inventoryItemSchema, {
                    gardenId: { type: 'integer' },
                    blockId: { type: 'string' },
                    gardenName: { type: 'string' },
                }),
                404: { description: 'Garden box not found.' },
            },
        }),
        authValidator(['user', 'admin']),
        zValidator('param', gardenBoxInventoryParamsSchema),
        zValidator('query', z.object(paginationQuery())),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { gardenId, blockId } = context.req.valid('param');
            const gardenBox = await getGardenBoxForAccount(
                accountId,
                gardenId,
                blockId,
            );
            if (!gardenBox) {
                return context.json({ error: 'Garden box not found' }, 404);
            }

            const inventory = await getGardenBoxInventory(
                accountId,
                gardenId,
                blockId,
            );
            const [items] = await enrichInventoryItems([inventory]);

            const stored = await getGardenBoxStoredPackUnits(
                accountId,
                gardenId,
                blockId,
            );
            const inventoryItems = [
                ...(items ?? []),
                ...stored.map((unit) => ({
                    entityTypeName: 'block',
                    entityId: unit.entityId,
                    amount: 1,
                    name: unit.modelName,
                    packUnit: {
                        purchaseId: unit.purchaseId,
                        lineId: unit.lineId,
                        unitOrdinal: unit.unitOrdinal,
                    },
                    blockId: unit.blockId,
                    variant: unit.variant,
                })),
            ];
            const page = inventoryPage(
                inventoryItems,
                context.req.valid('query'),
                JSON.stringify([
                    'garden-box-inventory',
                    accountId,
                    gardenId,
                    blockId,
                ]),
                (item) =>
                    JSON.stringify(
                        'packUnit' in item && item.packUnit
                            ? [
                                  1,
                                  item.packUnit.purchaseId,
                                  item.packUnit.lineId,
                                  item.packUnit.unitOrdinal,
                              ]
                            : [0, item.entityTypeName, item.entityId],
                    ),
            );
            return context.json({ ...gardenBox, ...page });
        },
    ),
    putGardenBoxesByGardenIdByBlockId: route(
        '/garden-boxes/:gardenId/:blockId',
        describeRoute({
            description:
                'Garden box inventory replacement is disabled. Use the atomic garden block place and store routes.',
            security: authSecurity,
            tags: ['Inventory'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', gardenBoxInventoryParamsSchema),
        async (context) => {
            context.header('Allow', 'GET');
            return context.json(
                {
                    error: 'Garden box inventory replacement is disabled. Use the atomic garden block place and store routes.',
                    code: 'GARDEN_BOX_INVENTORY_REPLACEMENT_DISABLED',
                },
                405,
            );
        },
    ),
    postAdventByGardenIdItemsBlockByEntityIdPlace: route(
        '/advent/:gardenId/items/block/:entityId/place',
        describeRoute({
            description:
                'Place and consume one eligible Advent reward from the current account’s backpack in an owned garden. Retrying the same operation ID returns the original placement.',
            security: authSecurity,
            tags: ['Inventory'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', adventInventoryBlockPlacementParamsSchema),
        zValidator('json', adventInventoryBlockPlacementBodySchema),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { gardenId, entityId } = context.req.valid('param');
            const { operationId } = context.req.valid('json');
            try {
                const result = await placeAdventInventoryBlockForAccount({
                    accountId,
                    gardenId,
                    entityId,
                    operationId,
                });
                if (!result.ok) {
                    return context.json(
                        { error: result.error, code: result.code },
                        result.status,
                    );
                }

                return context.json({
                    id: result.id,
                    position: result.position,
                    item: result.item,
                });
            } catch (error) {
                console.error('advent.inventory.place.failed', {
                    gardenId,
                    entityId,
                    error: neonPoolErrorDetails(error),
                });
                return context.json(
                    {
                        error: 'Adventski predmet nije moguće postaviti.',
                        code: 'ADVENT_PLACEMENT_FAILED',
                    },
                    500,
                );
            }
        },
    ),
    postGardenBoxesByGardenIdByBlockIdItemsBlockByEntityIdPlace: route(
        '/garden-boxes/:gardenId/:blockId/items/block/:entityId/place',
        describeRoute({
            description:
                'Atomically place and consume one block from a garden box. New clients can replay an exact bounded operation ID; legacy requests receive a one-shot server identity.',
            security: authSecurity,
            tags: ['Inventory'],
        }),
        authValidator(['user', 'admin']),
        zValidator('param', gardenBoxInventoryBlockPlacementParamsSchema),
        zValidator('json', gardenBoxBlockPlacementBodySchema),
        async (context) => {
            const { accountId } = context.get('authContext');
            const { gardenId, blockId, entityId } = context.req.valid('param');
            const { operationId } = context.req.valid('json');
            try {
                const result = await placeGardenBoxBlockForAccount({
                    accountId,
                    gardenId,
                    gardenBoxBlockId: blockId,
                    entityId,
                    operationId:
                        resolveGardenBoxBlockPlacementOperationId(operationId),
                });
                if (!result.ok) {
                    return context.json(
                        { error: result.error, code: result.code },
                        result.status,
                    );
                }

                return context.json({
                    id: result.blockId,
                    position: result.position,
                    item: result.item,
                });
            } catch (error) {
                console.error('Failed to place block from garden box', {
                    accountId,
                    gardenId,
                    gardenBoxBlockId: blockId,
                    entityId,
                    error,
                });
                return context.json({ error: 'Failed to place block' }, 500);
            }
        },
    ),
};

export default app;
