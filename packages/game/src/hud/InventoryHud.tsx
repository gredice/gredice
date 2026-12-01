import type { BlockData, OperationData, PlantSortData } from '@gredice/client';
import {
    adventTreeBlockName,
    isAdventGiftBoxBlockName,
} from '@gredice/js/adventGiftBoxes';
import { BlockImage } from '@gredice/ui/BlockImage';
import { GameBackpackIcon as BackpackIcon } from '@gredice/ui/GameIcons';
import { Add } from '@gredice/ui/icons';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import {
    GARDEN_BOX_BLOCK_STACK_LIMIT,
    getGardenBoxInventoryCapacity,
} from '../gardenBoxInventoryLimits';
import { useAdventInventoryPlaceBlock } from '../hooks/useAdventInventoryPlaceBlock';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useGardenBoxPlaceBlock } from '../hooks/useGardenBoxPlaceBlock';
import { useGardenPackInventory } from '../hooks/useGardenPackInventory';
import { useInventory } from '../hooks/useInventory';
import { useOperations } from '../hooks/useOperations';
import { useSorts } from '../hooks/usePlantSorts';
import { GameModal, type GameModalHelp } from '../shared-ui/game-modal';
import {
    GameCandyButton,
    GameMedallionButton,
    gameChipTabClassName,
    gameSocketClassName,
    gameTagClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import {
    normalizeBackpackTab,
    useBackpackOpenParam,
    useBackpackTabParam,
} from '../useUrlState';
import { GardenPackInventory } from './GardenPackInventory';
import railStyles from './HudRail.module.css';
import styles from './InventoryHud.module.css';
import type { GardenPackInventoryPlacement } from './ownedGardenPackInventory';

const BACKPACK_GRID_SIZE = 24;
const inventoryBackpackIconSrc = '/assets/hud/inventory-backpack.webp';

type InventoryItemData = {
    entityTypeName: string;
    entityId: string;
    amount: number;
    adventPlaceable?: boolean;
    packUnit?: { purchaseId: string; lineId: string; unitOrdinal: number };
    name?: string;
    image?: string;
};

type GardenBoxInventoryData = {
    blockId: string;
    gardenId: number;
    gardenName?: string | null;
    items: InventoryItemData[];
};

type InventoryData = {
    items: InventoryItemData[];
    gardenBoxes?: GardenBoxInventoryData[];
};

type SelectedInventoryItem = {
    item: InventoryItemData;
    source: 'backpack' | 'gardenBox';
    gardenBox?: GardenBoxInventoryData;
};

function inventoryItemKey(
    item: Pick<InventoryItemData, 'entityTypeName' | 'entityId'>,
) {
    return `${item.entityTypeName}-${item.entityId}`;
}

function inventoryItemTotal(items: InventoryItemData[]) {
    return items.reduce((sum, item) => sum + item.amount, 0);
}

function getInventoryBlockData(
    blockData: BlockData[] | null | undefined,
    item: InventoryItemData | null | undefined,
) {
    if (item?.entityTypeName !== 'block') {
        return undefined;
    }

    const blockById = blockData?.find(
        (block) => block.id.toString() === item.entityId,
    );
    if (blockById) {
        return blockById;
    }

    return blockData?.find(
        (block) =>
            block.information.name === item.entityId ||
            block.information.name === item.name ||
            block.information.label === item.entityId ||
            block.information.label === item.name,
    );
}

function inventoryItemDisplayName({
    item,
    sortData,
    operationData,
    blockData,
}: {
    item: InventoryItemData;
    sortData?: PlantSortData;
    operationData?: OperationData;
    blockData?: BlockData;
}) {
    return (
        sortData?.information?.name ??
        operationData?.information?.label ??
        blockData?.information.label ??
        item.name ??
        operationData?.information?.name ??
        item.entityTypeName
    );
}

function resolveBlockImageName(item?: InventoryItemData) {
    if (item?.entityTypeName !== 'block') {
        return null;
    }

    const blockName = item.name ?? item.entityId;
    return /^\d+$/u.test(blockName) ? null : blockName;
}

function InventoryItemCell({
    item,
    sortData,
    operationData,
    blockData,
    onClick,
}: {
    item?: InventoryItemData;
    sortData?: PlantSortData;
    operationData?: OperationData;
    blockData?: BlockData;
    onClick: () => void;
}) {
    if (!item) {
        // Empty slot
        return (
            <div className="aspect-square rounded-[1.125rem] border-2 border-dashed border-tertiary/50 bg-tertiary/10" />
        );
    }

    const displayName = inventoryItemDisplayName({
        item,
        sortData,
        operationData,
        blockData,
    });
    const blockImageName = resolveBlockImageName(item);

    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={
                item.packUnit
                    ? `${displayName}, predmet iz paketa ${item.packUnit.unitOrdinal}`
                    : undefined
            }
            data-stored-pack-unit={
                item.packUnit
                    ? `${item.packUnit.purchaseId}:${item.packUnit.lineId}:${item.packUnit.unitOrdinal}`
                    : undefined
            }
            className={cx(
                gameSocketClassName,
                'relative aspect-square overflow-visible p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            )}
        >
            {sortData ? (
                <div className="relative size-full overflow-hidden rounded-[0.875rem]">
                    <PlantOrSortImage
                        fill
                        sizes="(max-width: 767px) calc((100vw - 5.5rem) / 6), 68px"
                        className="object-cover"
                        plantSort={sortData}
                    />
                </div>
            ) : operationData ? (
                <div className="flex size-full items-center justify-center rounded-[0.875rem]">
                    <OperationImage operation={operationData} size={48} />
                </div>
            ) : blockData ? (
                <div className="flex size-full items-center justify-center rounded-[0.875rem]">
                    <BlockImage
                        blockName={blockData.information.name}
                        alt={blockData.information.label}
                        width={48}
                        height={48}
                        className="size-full object-contain"
                    />
                </div>
            ) : blockImageName ? (
                <div className="flex size-full items-center justify-center rounded-[0.875rem]">
                    <BlockImage
                        blockName={blockImageName}
                        alt={item.name ?? blockImageName}
                        width={64}
                        height={64}
                        className="size-full object-contain p-2"
                    />
                </div>
            ) : (
                <div className="flex size-full items-center justify-center rounded-[0.875rem] px-1">
                    <Typography
                        level="body3"
                        className="line-clamp-2 max-w-full break-all text-center text-xs leading-tight"
                    >
                        {displayName}
                    </Typography>
                </div>
            )}

            <div
                className={cx(
                    gameTagClassName,
                    'absolute right-0.5 top-0.5 tabular-nums',
                )}
            >
                {item.amount > 99 ? '99+' : item.amount}
            </div>
        </button>
    );
}

function InventoryItemsGrid({
    items,
    keyPrefix,
    minSlots = BACKPACK_GRID_SIZE,
    operationLookup,
    sortData,
    blockData,
    onItemClick,
}: {
    items: InventoryItemData[];
    keyPrefix: string;
    minSlots?: number;
    operationLookup: Map<string, OperationData>;
    sortData?: PlantSortData[];
    blockData?: BlockData[] | null;
    onItemClick: (item: InventoryItemData) => void;
}) {
    const gridItems = useMemo(() => {
        const result: (InventoryItemData | null)[] = [...items];
        while (result.length < minSlots) {
            result.push(null);
        }
        return result;
    }, [items, minSlots]);

    return (
        <div className="grid grid-cols-6 gap-1">
            {gridItems.map((item, index) => {
                const key = item
                    ? `${keyPrefix}-${inventoryItemKey(item)}-${item.packUnit ? `${item.packUnit.purchaseId}:${item.packUnit.lineId}:${item.packUnit.unitOrdinal}` : 'ordinary'}`
                    : `${keyPrefix}-empty-${index}`;
                const itemSortData =
                    item?.entityTypeName === 'plantSort'
                        ? sortData?.find((s) => s.id === Number(item.entityId))
                        : undefined;
                const itemOperationData = item
                    ? operationLookup.get(inventoryItemKey(item))
                    : undefined;
                const itemBlockData = getInventoryBlockData(blockData, item);

                return (
                    <InventoryItemCell
                        key={key}
                        item={item ?? undefined}
                        sortData={itemSortData}
                        operationData={itemOperationData}
                        blockData={itemBlockData}
                        onClick={() => {
                            if (item) {
                                onItemClick(item);
                            }
                        }}
                    />
                );
            })}
        </div>
    );
}

function InventoryItemModal({
    item,
    source,
    gardenBox,
    sortData,
    operationData,
    blockData,
    open,
    onClose,
}: {
    item: InventoryItemData;
    source: SelectedInventoryItem['source'];
    gardenBox?: GardenBoxInventoryData;
    sortData?: PlantSortData;
    operationData?: OperationData;
    blockData?: BlockData;
    open: boolean;
    onClose: () => void;
}) {
    const placeGardenBoxBlock = useGardenBoxPlaceBlock();
    const { data: currentGarden } = useCurrentGarden();
    const wrongPackGarden = Boolean(
        item.packUnit && gardenBox?.gardenId !== currentGarden?.id,
    );
    const blockImageName = resolveBlockImageName(item);
    const isGardenBoxBlock =
        source === 'gardenBox' && item.entityTypeName === 'block';
    const blockName = blockData?.information.name;
    const isAdventBackpackBlock =
        source === 'backpack' &&
        item.entityTypeName === 'block' &&
        item.adventPlaceable === true &&
        Boolean(
            blockName &&
                (blockName === adventTreeBlockName ||
                    isAdventGiftBoxBlockName(blockName)),
        );
    const placeAdventBlock = useAdventInventoryPlaceBlock(
        isAdventBackpackBlock && currentGarden && !currentGarden.isSandbox
            ? currentGarden.id
            : undefined,
    );
    const placement = isAdventBackpackBlock
        ? placeAdventBlock
        : placeGardenBoxBlock;
    const canPlace = isAdventBackpackBlock
        ? placeAdventBlock.canPlace
        : Boolean(gardenBox && !wrongPackGarden);
    const displayName = inventoryItemDisplayName({
        item,
        sortData,
        operationData,
        blockData,
    });
    const description =
        blockData?.information.shortDescription ??
        sortData?.information?.shortDescription ??
        sortData?.information?.plant?.information?.description ??
        operationData?.information?.shortDescription ??
        blockData?.information.fullDescription;
    const showHowTo = item.entityTypeName !== 'block';
    async function handlePlaceBlock() {
        if (isAdventBackpackBlock) {
            placeAdventBlock.place(item.entityId, onClose);
            return;
        }
        if (!gardenBox || wrongPackGarden) {
            return;
        }

        try {
            await placeGardenBoxBlock.mutateAsync({
                gardenId: gardenBox.gardenId,
                gardenBoxBlockId: gardenBox.blockId,
                entityId: item.entityId,
                packUnit: item.packUnit,
            });
            onClose();
        } catch {
            return;
        }
    }

    return (
        <GameModal
            open={open}
            onOpenChange={(isOpen) => !isOpen && onClose()}
            title={displayName}
        >
            <Stack spacing={6}>
                <div className="flex gap-4 items-start">
                    {sortData ? (
                        <PlantOrSortImage
                            width={80}
                            height={80}
                            className="rounded-2xl border-2 border-tertiary/60 shrink-0"
                            plantSort={sortData}
                        />
                    ) : operationData ? (
                        <div className="size-20 rounded-2xl border-2 border-tertiary/60 shrink-0 flex items-center justify-center bg-background">
                            <OperationImage
                                operation={operationData}
                                size={64}
                            />
                        </div>
                    ) : blockData ? (
                        <BlockImage
                            blockName={blockData.information.name}
                            alt={blockData.information.label}
                            width={80}
                            height={80}
                            className="size-20 rounded-2xl border-2 border-tertiary/60 shrink-0 bg-background object-contain"
                        />
                    ) : blockImageName ? (
                        <div className="size-20 rounded-2xl border-2 border-tertiary/60 shrink-0 flex items-center justify-center bg-tertiary/10">
                            <BlockImage
                                blockName={blockImageName}
                                alt={displayName}
                                width={72}
                                height={72}
                                className="size-full object-contain p-2"
                            />
                        </div>
                    ) : (
                        <div className="size-20 rounded-2xl border-2 border-tertiary/60 shrink-0 flex items-center justify-center bg-tertiary/10">
                            <Typography level="body2" center>
                                {displayName}
                            </Typography>
                        </div>
                    )}
                    <Stack spacing={2} className="min-w-0">
                        <Row spacing={2} alignItems="center">
                            <Typography
                                level="body1"
                                className="font-extrabold"
                            >
                                {displayName}
                            </Typography>
                        </Row>
                        {description && (
                            <Typography level="body2">{description}</Typography>
                        )}
                    </Stack>
                </div>

                {showHowTo && (
                    <Stack
                        spacing={3}
                        className="rounded-2xl border-2 border-tertiary/50 bg-tertiary/10 p-3"
                    >
                        <Typography level="body2" className="font-extrabold">
                            Kako koristiti:
                        </Typography>
                        <Stack spacing={2}>
                            {item.entityTypeName === 'plantSort' ? (
                                <>
                                    <Typography level="body3">
                                        1. Odaberi prazno polje na gredici
                                    </Typography>
                                    <Typography level="body3">
                                        2. Klikni &quot;Posadi biljku&quot; i
                                        odaberi ovu sortu
                                    </Typography>
                                    <Typography level="body3">
                                        3. U košari označi &quot;Koristi iz
                                        ruksaka&quot;
                                    </Typography>
                                </>
                            ) : (
                                <>
                                    <Typography level="body3">
                                        1. Odaberi gredicu u vrtu
                                    </Typography>
                                    <Typography level="body3">
                                        2. Dodaj radnju u košaru
                                    </Typography>
                                    <Typography level="body3">
                                        3. U košari označi &quot;Koristi iz
                                        ruksaka&quot;
                                    </Typography>
                                </>
                            )}
                        </Stack>
                    </Stack>
                )}
                {(isGardenBoxBlock || isAdventBackpackBlock) && (
                    <Stack spacing={1}>
                        <GameCandyButton
                            tone="grass"
                            startDecorator={
                                placement.isPending ? (
                                    <Spinner
                                        loadingLabel="Učitavanje"
                                        className="shrink-0"
                                    />
                                ) : (
                                    <Add className="size-4" />
                                )
                            }
                            disabled={!canPlace || placement.isPending}
                            onClick={handlePlaceBlock}
                        >
                            Dodaj u vrt
                        </GameCandyButton>
                        {wrongPackGarden && (
                            <Typography level="body3">
                                Prije postavljanja odaberi vrt u kojem je ova
                                kutija.
                            </Typography>
                        )}
                        {isAdventBackpackBlock && !canPlace && (
                            <Typography level="body3">
                                Za postavljanje odaberi svoj vrt.
                            </Typography>
                        )}
                        {placement.error instanceof Error && (
                            <Typography
                                level="body3"
                                className="text-red-600 dark:text-red-400"
                                role="alert"
                            >
                                {placement.error.message}
                            </Typography>
                        )}
                    </Stack>
                )}
            </Stack>
        </GameModal>
    );
}

function GardenBoxInventoryGroup({
    gardenBox,
    index,
    operationLookup,
    sortData,
    blockData,
    onItemClick,
}: {
    gardenBox: GardenBoxInventoryData;
    index: number;
    operationLookup: Map<string, OperationData>;
    sortData?: PlantSortData[];
    blockData?: BlockData[] | null;
    onItemClick: (item: InventoryItemData) => void;
}) {
    const capacity = getGardenBoxInventoryCapacity(gardenBox.items);

    return (
        <Stack
            spacing={3}
            className="rounded-2xl border-2 border-tertiary/50 bg-tertiary/10 p-3"
        >
            <Row spacing={3} alignItems="center">
                <BlockImage
                    blockName="GardenBox"
                    alt="Vrtna kutija"
                    width={40}
                    height={40}
                    className="size-10 rounded-xl border-2 border-tertiary/60 bg-background"
                />
                <Stack spacing={0} className="min-w-0 flex-1">
                    <Typography level="body2" className="font-extrabold">
                        Vrtna kutija {index + 1}
                    </Typography>
                    <Typography level="body3" secondary>
                        {[
                            gardenBox.gardenName,
                            `${capacity.stackCount.toString()}/${capacity.maxStacks.toString()} vrsta`,
                            `${capacity.blockCount.toString()}/${capacity.maxBlocks.toString()} blokova`,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Typography>
                </Stack>
            </Row>
            <InventoryItemsGrid
                items={gardenBox.items}
                keyPrefix={`garden-box-${gardenBox.gardenId}-${gardenBox.blockId}`}
                minSlots={GARDEN_BOX_BLOCK_STACK_LIMIT}
                operationLookup={operationLookup}
                sortData={sortData}
                blockData={blockData}
                onItemClick={onItemClick}
            />
            {gardenBox.items.length === 0 && (
                <Typography level="body3" secondary className="text-center">
                    Kutija je prazna.
                </Typography>
            )}
        </Stack>
    );
}

const inventoryHelp: GameModalHelp = {
    label: 'O ruksaku',
    content: (
        <>
            <p>
                Predmeti u ruksaku koje možeš iskoristiti pri sadnji ili
                izvođenju radnji u vrtu.
            </p>
            <p>Klikni na predmet za više informacija.</p>
        </>
    ),
};

export function InventoryHud({
    hideTrigger = false,
    packPlacement,
    previewLayouts = true,
}: {
    // The avatar walk-through opens garden boxes straight from the world, so
    // the modal is mounted without its HUD shell and backpack button.
    hideTrigger?: boolean;
    packPlacement?: GardenPackInventoryPlacement;
    previewLayouts?: boolean;
} = {}) {
    const { data: inventory } = useInventory();
    const { data: operations } = useOperations();
    const blockCatalogue = useBlockData();
    const { data: blockData } = blockCatalogue;
    const { track } = useGameAnalytics();
    const [isOpen, setIsOpen] = useBackpackOpenParam();
    const packs = useGardenPackInventory(isOpen);
    const [backpackTabParam, setBackpackTabParam] = useBackpackTabParam();
    const requestedTab = normalizeBackpackTab(backpackTabParam);
    const backpackTab =
        requestedTab === 'gardenPacks' && !packs.visible
            ? 'backpack'
            : requestedTab;
    const openGardenBoxBlockId = useGameState(
        (state) => state.openGardenBoxBlockId,
    );
    const setOpenGardenBoxBlockId = useGameState(
        (state) => state.setOpenGardenBoxBlockId,
    );
    const wasOpenRef = useRef(isOpen);
    const [selectedItem, setSelectedItem] =
        useState<SelectedInventoryItem | null>(null);

    const inventoryData = inventory as InventoryData | null | undefined;
    const items = inventoryData?.items ?? [];
    const gardenBoxes = inventoryData?.gardenBoxes ?? [];
    const gardenBoxItems = useMemo(
        () => gardenBoxes.flatMap((gardenBox) => gardenBox.items),
        [gardenBoxes],
    );
    const allItems = useMemo(
        () => [...items, ...gardenBoxItems],
        [gardenBoxItems, items],
    );

    // Extract plant sort IDs for fetching sort data
    const plantSortIds = useMemo(() => {
        return Array.from(
            new Set(
                allItems
                    .filter((item) => item.entityTypeName === 'plantSort')
                    .map((item) => Number(item.entityId)),
            ),
        );
    }, [allItems]);

    const { data: sortData } = useSorts(
        plantSortIds.length > 0 ? plantSortIds : undefined,
    );

    const operationLookup = useMemo(() => {
        if (!operations) {
            return new Map<string, OperationData>();
        }
        return new Map(
            operations.map((operation) => [
                `${operation.entityType.name}-${operation.id}`,
                operation,
            ]),
        );
    }, [operations]);

    const backpackItemsTotal = useMemo(
        () => inventoryItemTotal(items),
        [items],
    );
    const gardenBoxItemsTotal = useMemo(
        () => inventoryItemTotal(gardenBoxItems),
        [gardenBoxItems],
    );
    const totalItems = useMemo(
        () => backpackItemsTotal + gardenBoxItemsTotal,
        [backpackItemsTotal, gardenBoxItemsTotal],
    );

    useEffect(() => {
        if (!openGardenBoxBlockId) return;

        setBackpackTabParam('gardenBoxes');
        setIsOpen(true);
    }, [openGardenBoxBlockId, setBackpackTabParam, setIsOpen]);

    useEffect(() => {
        if (wasOpenRef.current && !isOpen) {
            setSelectedItem(null);
            setOpenGardenBoxBlockId(null);
        }

        wasOpenRef.current = isOpen;
    }, [isOpen, setOpenGardenBoxBlockId]);

    const selectedSortData =
        selectedItem?.item.entityTypeName === 'plantSort'
            ? sortData?.find((s) => s.id === Number(selectedItem.item.entityId))
            : undefined;
    const selectedOperationData = selectedItem
        ? operationLookup.get(inventoryItemKey(selectedItem.item))
        : undefined;
    const selectedBlockData = getInventoryBlockData(
        blockData,
        selectedItem?.item,
    );

    const handleItemClick = (
        item: InventoryItemData,
        source: 'backpack' | 'gardenBox',
        gardenBox?: GardenBoxInventoryData,
    ) => {
        track('game_inventory_item_opened', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            source,
        });
        setSelectedItem({
            item,
            source,
            gardenBox,
        });
    };

    const handleOpenChange = (open: boolean) => {
        if (open) {
            track('game_inventory_opened', {
                total_items: totalItems,
            });
        }
        setIsOpen(open);
        if (!open) {
            setSelectedItem(null);
            setOpenGardenBoxBlockId(null);
        }
    };
    const handleTabChange = (value: string) => {
        setBackpackTabParam(normalizeBackpackTab(value));
    };

    const tabCountClassName =
        'ml-1 rounded-full bg-background/70 px-1.5 text-[10px] font-extrabold leading-4 tabular-nums';

    const modal = (
        <GameModal
            open={isOpen}
            onOpenChange={handleOpenChange}
            title="Inventar"
            className={railStyles.panel}
            help={inventoryHelp}
            headerIcon={
                <Image
                    alt=""
                    aria-hidden="true"
                    className="h-auto w-10 max-w-none object-contain drop-shadow-[0_2px_3px_rgb(15_23_42_/_0.25)]"
                    data-inventory-modal-icon="true"
                    height={40}
                    src={inventoryBackpackIconSrc}
                    unoptimized
                    width={40}
                />
            }
            trigger={
                hideTrigger ? undefined : (
                    <GameMedallionButton
                        active={isOpen}
                        aria-label={
                            backpackItemsTotal > 0
                                ? `Inventar, broj predmeta: ${backpackItemsTotal}`
                                : 'Inventar'
                        }
                        badge={
                            backpackItemsTotal > 0
                                ? backpackItemsTotal > 99
                                    ? '99+'
                                    : backpackItemsTotal
                                : undefined
                        }
                        data-inventory-hud-shell="true"
                        icon={
                            <Image
                                alt=""
                                aria-hidden="true"
                                data-inventory-trigger-icon="true"
                                draggable={false}
                                height={48}
                                loading="eager"
                                src={inventoryBackpackIconSrc}
                                unoptimized
                                width={48}
                            />
                        }
                        label="Inventar"
                        medallionClassName="md:size-14"
                        size="md"
                        tone="grass"
                    />
                )
            }
        >
            <Stack spacing={4}>
                <Tabs
                    value={backpackTab}
                    onValueChange={handleTabChange}
                    className="flex flex-col"
                >
                    <TabsList className={cx(styles.tabs, 'w-full')}>
                        <TabsTrigger
                            className={gameChipTabClassName}
                            value="backpack"
                        >
                            <Row spacing={2} alignItems="center">
                                <BackpackIcon className="size-4 shrink-0" />
                                <Typography>Ruksak</Typography>
                                <span className={tabCountClassName}>
                                    {backpackItemsTotal}
                                </span>
                            </Row>
                        </TabsTrigger>
                        <TabsTrigger
                            className={gameChipTabClassName}
                            value="gardenBoxes"
                        >
                            <Row spacing={2} alignItems="center">
                                <BlockImage
                                    blockName="GardenBox"
                                    alt=""
                                    width={16}
                                    height={16}
                                    className="size-4 shrink-0"
                                />
                                <Typography>Kutije</Typography>
                                <span className={tabCountClassName}>
                                    {gardenBoxes.length}
                                </span>
                            </Row>
                        </TabsTrigger>
                        {packs.visible && (
                            <TabsTrigger
                                className={gameChipTabClassName}
                                value="gardenPacks"
                            >
                                <Row spacing={1} alignItems="center">
                                    <BackpackIcon className="size-4 shrink-0" />
                                    <Typography>Paketi</Typography>
                                    <span className={tabCountClassName}>
                                        {packs.purchases.length}
                                        {packs.hasNextPage ? '+' : ''}
                                    </span>
                                </Row>
                            </TabsTrigger>
                        )}
                    </TabsList>
                    {packs.visible && (
                        <TabsContent value="gardenPacks" className="mt-4">
                            <GardenPackInventory
                                inventory={packs}
                                blockData={blockData}
                                catalogue={blockCatalogue}
                                placement={packPlacement}
                                previewLayouts={previewLayouts}
                                onPlaced={() => handleOpenChange(false)}
                            />
                        </TabsContent>
                    )}
                    <TabsContent value="backpack" className="mt-4">
                        <InventoryItemsGrid
                            items={items}
                            keyPrefix="backpack"
                            operationLookup={operationLookup}
                            sortData={sortData}
                            blockData={blockData}
                            onItemClick={(item) =>
                                handleItemClick(item, 'backpack')
                            }
                        />
                    </TabsContent>
                    <TabsContent value="gardenBoxes" className="mt-4">
                        <Stack spacing={3}>
                            {gardenBoxes.length === 0 ? (
                                <Typography
                                    level="body3"
                                    secondary
                                    className="text-center"
                                >
                                    Još nema vrtnih kutija.
                                </Typography>
                            ) : (
                                gardenBoxes.map((gardenBox, index) => (
                                    <GardenBoxInventoryGroup
                                        key={`${gardenBox.gardenId}-${gardenBox.blockId}`}
                                        gardenBox={gardenBox}
                                        index={index}
                                        operationLookup={operationLookup}
                                        sortData={sortData}
                                        blockData={blockData}
                                        onItemClick={(item) =>
                                            handleItemClick(
                                                item,
                                                'gardenBox',
                                                gardenBox,
                                            )
                                        }
                                    />
                                ))
                            )}
                        </Stack>
                    </TabsContent>
                </Tabs>
            </Stack>
        </GameModal>
    );

    return (
        <>
            {modal}
            {selectedItem && (
                <InventoryItemModal
                    item={selectedItem.item}
                    source={selectedItem.source}
                    gardenBox={selectedItem.gardenBox}
                    sortData={selectedSortData}
                    operationData={selectedOperationData}
                    blockData={selectedBlockData}
                    open={Boolean(selectedItem)}
                    onClose={() => setSelectedItem(null)}
                />
            )}
        </>
    );
}
