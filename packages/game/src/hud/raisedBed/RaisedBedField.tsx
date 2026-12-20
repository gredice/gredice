import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { rectSwappingStrategy, SortableContext } from '@dnd-kit/sortable';
import {
    GameHeartIcon,
    GameLightningIcon,
    GameHistoryIcon as History,
    GameSeedPacketIcon as PlantingSeedIcon,
} from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import {
    type CSSProperties,
    type ReactNode,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useAllSorts } from '../../hooks/usePlantSorts';
import {
    type ShoppingCartItemData,
    useShoppingCart,
} from '../../hooks/useShoppingCart';
import { useSwapShoppingCartPositions } from '../../hooks/useSwapShoppingCartPositions';
import { useIsLocalHudPreview } from '../../localPreview';
import { previewStorageKey } from '../../previewStorageKey';
import { isRaisedBedAbandoned } from '../../raisedBedConstants';
import {
    gameFadeInClassName,
    gameHoverHopClassName,
    gameHoverSpinClassName,
    gameHoverWiggleClassName,
    gameMotionIndex,
    gamePopClassName,
    gamePopEachClassName,
    useGamePresence,
} from '../../shared-ui/game-motion';
import { GameMedallionButton } from '../../shared-ui/game-pieces/GamePieces';
import { raisedBedFieldSectionCount } from '../../utils/raisedBedBlocks';
import {
    getRaisedBedFieldPlantHistory,
    isRaisedBedFieldOccupied,
} from '../../utils/raisedBedFields';
import { getRaisedBedCloseupFieldIndex } from '../../utils/raisedBedOrientation';
import { buildAdvancedSowingGardenPlantingVisuals } from './advancedSowingGardenVisuals';
import { getRaisedBedPlantingCountsByPosition } from './advancedSowingSubmission';
import { getRaisedBedFieldPlantingState } from './plantLifecycleMilestones';
import {
    getRaisedBedFieldRelationshipIndicators,
    type RaisedBedFieldRelationshipIndicator as RaisedBedFieldRelationshipIndicatorData,
    type RaisedBedFieldRelationshipIndicatorDirection,
} from './plantRelationshipSignals';
import { RaisedBedAdvancedSowingOverlay } from './RaisedBedAdvancedSowingOverlay';
import styles from './RaisedBedField.module.css';
import { RaisedBedFieldAbandoned } from './RaisedBedFieldAbandoned';
import { RaisedBedFieldInvalidShape } from './RaisedBedFieldInvalidShape';
import { RaisedBedFieldItem } from './RaisedBedFieldItem';
import { RaisedBedFieldRelationshipIndicator } from './RaisedBedFieldRelationshipIndicator';
import { SortableFieldItem } from './SortableFieldItem';

/*
 * The fields pop in from the top left corner along the diagonals when the
 * close-up opens. The step is short, so the whole bed has arrived within
 * about 400 ms and no field waits long to be tapped.
 */
const fieldEntranceStyle: CSSProperties & Record<string, string> = {
    '--motion-stagger': '14ms',
};

type PendingFieldMove = {
    fromPositionIndex: number;
    itemA: ShoppingCartItemData;
    itemB?: ShoppingCartItemData;
    sequence: number;
    toPositionIndex: number;
};

type RaisedBedFieldLayerPreferences = {
    showPlantHistoryBadges: boolean;
    showRelationshipIndicators: boolean;
};

type RaisedBedFieldRelationshipIndicatorLayer =
    RaisedBedFieldRelationshipIndicatorData & {
        showBadge: boolean;
    };

const RAISED_BED_FIELD_LAYER_PREFERENCES_STORAGE_KEY =
    'gredice:raised-bed-field-layer-preferences';
const DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES: RaisedBedFieldLayerPreferences =
    {
        showPlantHistoryBadges: true,
        showRelationshipIndicators: true,
    };
const OPPOSITE_RELATIONSHIP_DIRECTIONS: Record<
    RaisedBedFieldRelationshipIndicatorDirection,
    RaisedBedFieldRelationshipIndicatorDirection
> = {
    bottom: 'top',
    bottomLeft: 'topRight',
    bottomRight: 'topLeft',
    left: 'right',
    right: 'left',
    top: 'bottom',
    topLeft: 'bottomRight',
    topRight: 'bottomLeft',
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isRaisedBedCartPlantItem(
    item: ShoppingCartItemData,
    gardenId: number,
    raisedBedId: number,
): item is ShoppingCartItemData & { positionIndex: number } {
    return (
        item.gardenId === gardenId &&
        item.raisedBedId === raisedBedId &&
        item.entityTypeName === 'plantSort' &&
        item.status === 'new' &&
        typeof item.positionIndex === 'number'
    );
}

function readRaisedBedFieldLayerPreferences(
    storageKey: string,
): RaisedBedFieldLayerPreferences {
    if (typeof window === 'undefined') {
        return DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES;
    }

    try {
        const storedValue = window.localStorage.getItem(storageKey);
        if (!storedValue) {
            return DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES;
        }

        const parsedValue: unknown = JSON.parse(storedValue);
        if (!isRecord(parsedValue)) {
            return DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES;
        }

        return {
            showPlantHistoryBadges:
                typeof parsedValue.showPlantHistoryBadges === 'boolean'
                    ? parsedValue.showPlantHistoryBadges
                    : DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES.showPlantHistoryBadges,
            showRelationshipIndicators:
                typeof parsedValue.showRelationshipIndicators === 'boolean'
                    ? parsedValue.showRelationshipIndicators
                    : DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES.showRelationshipIndicators,
        };
    } catch {
        return DEFAULT_RAISED_BED_FIELD_LAYER_PREFERENCES;
    }
}

function writeRaisedBedFieldLayerPreferences(
    storageKey: string,
    preferences: RaisedBedFieldLayerPreferences,
) {
    if (typeof window === 'undefined') {
        return;
    }

    try {
        window.localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
        // Layer visibility is a convenience preference; ignore storage failures.
    }
}

function addRelationshipIndicatorLayer(
    indicatorsByPosition: Map<
        number,
        RaisedBedFieldRelationshipIndicatorLayer[]
    >,
    indicator: RaisedBedFieldRelationshipIndicatorLayer,
) {
    const indicators = indicatorsByPosition.get(indicator.positionIndex) ?? [];
    indicators.push(indicator);
    indicatorsByPosition.set(indicator.positionIndex, indicators);
}

function RaisedBedFieldLayerToggle({
    children,
    isPressed,
    label,
    onClick,
    storageName,
}: {
    children: ReactNode;
    isPressed: boolean;
    label: string;
    onClick: () => void;
    storageName: 'history' | 'planting' | 'relationships';
}) {
    // A medallion beside the bed: cream while the layer is off, a grass
    // medallion with a soft ring while it is on.
    return (
        <GameMedallionButton
            active={isPressed}
            aria-pressed={isPressed}
            data-raised-bed-layer-control={storageName}
            icon={children}
            label={label}
            onClick={onClick}
            size="md"
            tone={isPressed ? 'grass' : 'cream'}
        />
    );
}

export function RaisedBedField({
    gardenId,
    raisedBedId,
}: {
    gardenId: number;
    raisedBedId: number;
}) {
    const { data: garden, isLoading: isGardenLoading } = useCurrentGarden();
    const { data: cart, isLoading: isCartLoading } = useShoppingCart();
    const { track } = useGameAnalytics();
    const swapPositions = useSwapShoppingCartPositions();
    const [pendingMove, setPendingMove] = useState<PendingFieldMove | null>(
        null,
    );
    const moveSequenceRef = useRef(0);
    const [dropAnimationDisabled, setDropAnimationDisabled] = useState(false);
    const [isHudDialogOpen, setIsHudDialogOpen] = useState(false);
    const [isPlantingMode, setIsPlantingMode] = useState(false);
    // Once the player has switched planting mode, the fields' new content
    // fades in row by row; the first view of the bed arrives with the bed.
    const [plantingModeSwitched, setPlantingModeSwitched] = useState(false);
    const isLocalHudPreview = useIsLocalHudPreview();
    const layerStorageKey = previewStorageKey(
        RAISED_BED_FIELD_LAYER_PREFERENCES_STORAGE_KEY,
        isLocalHudPreview,
    );
    const [layerPreferences, setLayerPreferences] = useState(() =>
        readRaisedBedFieldLayerPreferences(layerStorageKey),
    );
    const raisedBed = garden?.raisedBeds.find((bed) => bed.id === raisedBedId);
    const plantHistoryToggleLabel = layerPreferences.showPlantHistoryBadges
        ? 'Sakrij prethodne biljke'
        : 'Prikaži prethodne biljke';
    const relationshipsToggleLabel = layerPreferences.showRelationshipIndicators
        ? 'Sakrij dobre i loše susjede'
        : 'Prikaži dobre i loše susjede';
    const plantingModeToggleLabel = isPlantingMode
        ? 'Završi dodavanje biljaka'
        : 'Dodaj biljku u polje';

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        }),
        useSensor(TouchSensor, {
            activationConstraint: {
                delay: 200,
                tolerance: 5,
            },
        }),
        useSensor(KeyboardSensor),
    );

    useEffect(() => {
        if (!dropAnimationDisabled) {
            return;
        }

        const timeoutId = window.setTimeout(() => {
            setDropAnimationDisabled(false);
        }, 250);

        return () => window.clearTimeout(timeoutId);
    }, [dropAnimationDisabled]);

    useEffect(() => {
        function syncDialogState() {
            const openDialog = document.querySelector(
                '[role="dialog"][data-open]',
            );
            setIsHudDialogOpen(Boolean(openDialog));
        }

        syncDialogState();
        const observer = new MutationObserver(() => {
            syncDialogState();
        });
        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['data-open'],
            childList: true,
            subtree: true,
        });

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        writeRaisedBedFieldLayerPreferences(layerStorageKey, layerPreferences);
    }, [layerPreferences, layerStorageKey]);

    // Determine which positions have cart items (draggable)
    const baseCartItemsByPosition = useMemo(() => {
        const itemsByPosition = new Map<number, ShoppingCartItemData>();

        for (const item of cart?.items ?? []) {
            if (isRaisedBedCartPlantItem(item, gardenId, raisedBedId)) {
                itemsByPosition.set(item.positionIndex, item);
            }
        }

        return itemsByPosition;
    }, [cart?.items, gardenId, raisedBedId]);

    // Keep a valid drop visually settled while the cart mutation catches up.
    const cartItemsByPosition = useMemo(() => {
        const itemsByPosition = new Map(baseCartItemsByPosition);

        if (!pendingMove) {
            return itemsByPosition;
        }

        itemsByPosition.set(pendingMove.toPositionIndex, {
            ...pendingMove.itemA,
            positionIndex: pendingMove.toPositionIndex,
        });

        if (pendingMove.itemB) {
            itemsByPosition.set(pendingMove.fromPositionIndex, {
                ...pendingMove.itemB,
                positionIndex: pendingMove.fromPositionIndex,
            });
        } else {
            itemsByPosition.delete(pendingMove.fromPositionIndex);
        }

        return itemsByPosition;
    }, [baseCartItemsByPosition, pendingMove]);
    const raisedBedSource: unknown = raisedBed;
    const persistedPlantings = isRecord(raisedBedSource)
        ? raisedBedSource.plantings
        : null;
    const relationshipPositions = new Set(
        raisedBed?.fields
            .filter((field) => field.active && field.plantSortId != null)
            .map((field) => field.positionIndex),
    );
    for (const position of cartItemsByPosition.keys())
        relationshipPositions.add(position);
    const needsSorts = Boolean(
        raisedBed?.isValid &&
            !isRaisedBedAbandoned(raisedBed.status) &&
            ((Array.isArray(persistedPlantings) &&
                persistedPlantings.length > 0) ||
                (layerPreferences.showRelationshipIndicators &&
                    relationshipPositions.size >= 2)),
    );
    const { data: allSorts } = useAllSorts(needsSorts);
    const plantingCountsByPosition = useMemo(
        () =>
            getRaisedBedPlantingCountsByPosition({
                cartItems: cart?.items ?? [],
                fields: raisedBed?.fields,
                gardenId,
                plantings: persistedPlantings,
                raisedBedId,
            }),
        [
            cart?.items,
            gardenId,
            raisedBed?.fields,
            raisedBedId,
            persistedPlantings,
        ],
    );

    useEffect(() => {
        if (!pendingMove) {
            return;
        }

        const targetItem = baseCartItemsByPosition.get(
            pendingMove.toPositionIndex,
        );
        const sourceItem = baseCartItemsByPosition.get(
            pendingMove.fromPositionIndex,
        );
        const sourceMatches = pendingMove.itemB
            ? sourceItem?.id === pendingMove.itemB.id
            : !sourceItem;

        if (targetItem?.id === pendingMove.itemA.id && sourceMatches) {
            setPendingMove(null);
        }
    }, [baseCartItemsByPosition, pendingMove]);

    // Turned off, the marks fade out before they go.
    const relationshipLayer = useGamePresence(
        layerPreferences.showRelationshipIndicators,
    );

    if (isRaisedBedAbandoned(raisedBed?.status)) {
        return <RaisedBedFieldAbandoned reason={raisedBed?.abandonReason} />;
    }

    if (!raisedBed?.isValid) {
        return <RaisedBedFieldInvalidShape />;
    }

    const blockCount = garden && raisedBed ? raisedBedFieldSectionCount : 1;
    const totalRows = blockCount * 3;
    const totalColumns = 3;
    const advancedSowingPlantings = buildAdvancedSowingGardenPlantingVisuals(
        persistedPlantings,
        totalRows * totalColumns,
    );
    const advancedSowingPositionIndices = new Set(
        advancedSowingPlantings.flatMap((planting) =>
            planting.memberships.map((membership) => membership.positionIndex),
        ),
    );
    const advancedSowingPlantSorts = (allSorts ?? []).map((sort) => ({
        coverUrl:
            sort.image?.cover?.url ??
            sort.information.plant.image?.cover?.url ??
            null,
        id: sort.id,
        name: sort.information.name,
    }));
    const advancedSowingStandardFields = raisedBed.fields.flatMap((field) =>
        field.active && typeof field.plantSortId === 'number'
            ? [
                  {
                      plantSortId: field.plantSortId,
                      plantStatus: field.plantStatus,
                      plantingState: getRaisedBedFieldPlantingState(field),
                      positionIndex: field.positionIndex,
                  },
              ]
            : [],
    );
    const rows = Array.from({ length: totalRows }, (_, index) => ({
        id: `row-${index.toString()}`,
        index,
    }));
    const columns = Array.from({ length: totalColumns }, (_, index) => ({
        id: `col-${index.toString()}`,
        index,
    }));

    // Build position index array for sortable context
    const allPositionIndices: number[] = [];
    for (const row of rows) {
        for (const column of columns) {
            allPositionIndices.push(
                getRaisedBedCloseupFieldIndex(
                    row.index,
                    column.index,
                    blockCount,
                ),
            );
        }
    }

    // Determine which positions have planted fields (not draggable)
    const plantedPositions = new Set(
        raisedBed.fields
            .filter((field) => isRaisedBedFieldOccupied(field))
            .map((field) => field.positionIndex),
    );
    const hasPlantHistory = raisedBed.fields.some(
        (field) =>
            getRaisedBedFieldPlantHistory(raisedBed.fields, field.positionIndex)
                .length > 0,
    );
    const relationshipIndicatorsByPosition = new Map<
        number,
        RaisedBedFieldRelationshipIndicatorLayer[]
    >();
    if (relationshipLayer.present) {
        for (const indicator of getRaisedBedFieldRelationshipIndicators({
            blockCount,
            cartItems: Array.from(cartItemsByPosition.values()),
            fields: raisedBed.fields,
            gardenId,
            raisedBedId,
            sorts: allSorts,
        })) {
            addRelationshipIndicatorLayer(relationshipIndicatorsByPosition, {
                ...indicator,
                showBadge: true,
            });
            addRelationshipIndicatorLayer(relationshipIndicatorsByPosition, {
                ...indicator,
                direction:
                    OPPOSITE_RELATIONSHIP_DIRECTIONS[indicator.direction],
                neighborPositionIndex: indicator.positionIndex,
                positionIndex: indicator.neighborPositionIndex,
                showBadge: false,
            });
        }
    }

    function handleDragEnd(event: DragEndEvent) {
        if (isHudDialogOpen) return;

        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const activePos = Number(active.id);
        const overPos = Number(over.id);

        const activeCartItem = cartItemsByPosition.get(activePos);
        const overCartItem = cartItemsByPosition.get(overPos);

        // Active item must be a cart item
        if (!activeCartItem) return;

        // Don't allow moving to a planted position
        if (plantedPositions.has(overPos)) return;

        const moveSequence = moveSequenceRef.current + 1;
        moveSequenceRef.current = moveSequence;

        setPendingMove({
            fromPositionIndex: activePos,
            itemA: activeCartItem,
            itemB: overCartItem,
            sequence: moveSequence,
            toPositionIndex: overPos,
        });
        setDropAnimationDisabled(true);
        track('game_raised_bed_field_moved', {
            from_position_index: activePos,
            garden_id: gardenId,
            raised_bed_id: raisedBedId,
            replaced_existing_cart_item: Boolean(overCartItem),
            to_position_index: overPos,
        });
        swapPositions.mutate(
            {
                itemA: activeCartItem,
                itemB: overCartItem,
                targetPositionIndex: overPos,
            },
            {
                onSettled: () => {
                    setPendingMove((currentMove) =>
                        currentMove?.sequence === moveSequence
                            ? null
                            : currentMove,
                    );
                },
            },
        );
    }

    const sortableItems = allPositionIndices.map((pos) => pos.toString());

    return (
        <div className="relative size-full">
            <div
                className={cx(
                    'absolute -left-[3.25rem] bottom-0 z-30 flex flex-col gap-2.5',
                    gamePopEachClassName,
                )}
            >
                <RaisedBedFieldLayerToggle
                    isPressed={isPlantingMode}
                    label={plantingModeToggleLabel}
                    onClick={() => {
                        setIsPlantingMode((current) => !current);
                        setPlantingModeSwitched(true);
                        track('game_raised_bed_planting_mode_toggled', {
                            enabled: !isPlantingMode,
                            garden_id: gardenId,
                            raised_bed_id: raisedBedId,
                        });
                    }}
                    storageName="planting"
                >
                    <PlantingSeedIcon
                        aria-hidden
                        className={gameHoverWiggleClassName}
                    />
                </RaisedBedFieldLayerToggle>
                {hasPlantHistory && (
                    <RaisedBedFieldLayerToggle
                        isPressed={layerPreferences.showPlantHistoryBadges}
                        label={plantHistoryToggleLabel}
                        onClick={() =>
                            setLayerPreferences((current) => ({
                                ...current,
                                showPlantHistoryBadges:
                                    !current.showPlantHistoryBadges,
                            }))
                        }
                        storageName="history"
                    >
                        <History
                            aria-hidden
                            className={gameHoverSpinClassName}
                        />
                    </RaisedBedFieldLayerToggle>
                )}
                <RaisedBedFieldLayerToggle
                    isPressed={layerPreferences.showRelationshipIndicators}
                    label={relationshipsToggleLabel}
                    onClick={() =>
                        setLayerPreferences((current) => ({
                            ...current,
                            showRelationshipIndicators:
                                !current.showRelationshipIndicators,
                        }))
                    }
                    storageName="relationships"
                >
                    <span
                        className={cx(
                            'flex items-center justify-center -space-x-1.5',
                            gameHoverHopClassName,
                        )}
                    >
                        <GameHeartIcon
                            aria-hidden
                            className="size-5 shrink-0"
                        />
                        <GameLightningIcon
                            aria-hidden
                            className="size-5 shrink-0"
                        />
                    </span>
                </RaisedBedFieldLayerToggle>
            </div>
            {advancedSowingPlantings.length > 0 ? (
                <RaisedBedAdvancedSowingOverlay
                    bedFieldCount={totalRows * totalColumns}
                    plantings={advancedSowingPlantings}
                    pendingPositionIndices={[...cartItemsByPosition.keys()]}
                    plantingMode={isPlantingMode}
                    plantSorts={advancedSowingPlantSorts}
                    raisedBedId={raisedBedId}
                    standardFields={advancedSowingStandardFields}
                />
            ) : null}
            <DndContext
                id={`raised-bed-field-${gardenId}-${raisedBedId}`}
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext
                    items={sortableItems}
                    strategy={rectSwappingStrategy}
                >
                    <div
                        className="size-full grid"
                        style={{
                            ...fieldEntranceStyle,
                            gridTemplateRows: `repeat(${totalRows}, minmax(0, 1fr))`,
                        }}
                    >
                        {rows.map((row) => (
                            <div
                                key={row.id}
                                className="size-full grid"
                                style={{
                                    gridTemplateColumns: `repeat(${totalColumns}, minmax(0, 1fr))`,
                                }}
                            >
                                {columns.map((column) => {
                                    const positionIndex =
                                        getRaisedBedCloseupFieldIndex(
                                            row.index,
                                            column.index,
                                            blockCount,
                                        );

                                    const isInCart =
                                        cartItemsByPosition.has(positionIndex);
                                    const isPlanted =
                                        plantedPositions.has(positionIndex);
                                    const isDragDisabled =
                                        isHudDialogOpen ||
                                        !isInCart ||
                                        isPlanted;

                                    return (
                                        <div
                                            key={`${row.id}-${column.id}`}
                                            className="size-full p-1"
                                        >
                                            <SortableFieldItem
                                                id={positionIndex.toString()}
                                                disabled={isDragDisabled}
                                                dropAnimationDisabled={
                                                    dropAnimationDisabled
                                                }
                                                showHandle={isInCart}
                                            >
                                                {({ isDragging }) => (
                                                    // The sortable node is
                                                    // dnd-kit's to move, so
                                                    // the field pops in here.
                                                    <div
                                                        className={cx(
                                                            'relative size-full',
                                                            gamePopClassName,
                                                        )}
                                                        style={gameMotionIndex(
                                                            row.index +
                                                                column.index,
                                                        )}
                                                        inert={
                                                            !isPlantingMode &&
                                                            advancedSowingPositionIndices.has(
                                                                positionIndex,
                                                            )
                                                        }
                                                    >
                                                        {/* Keyed by the mode: the
                                                            fields' content swaps
                                                            in, row by row (the
                                                            grid's 14 ms step, as
                                                            when the bed opens). */}
                                                        <div
                                                            className={cx(
                                                                'size-full',
                                                                plantingModeSwitched &&
                                                                    styles.modeWait,
                                                            )}
                                                            key={
                                                                isPlantingMode
                                                                    ? 'planting'
                                                                    : 'tending'
                                                            }
                                                            style={
                                                                plantingModeSwitched
                                                                    ? gameMotionIndex(
                                                                          row.index,
                                                                      )
                                                                    : undefined
                                                            }
                                                        >
                                                            <div
                                                                className={cx(
                                                                    'size-full',
                                                                    plantingModeSwitched &&
                                                                        gameFadeInClassName,
                                                                )}
                                                                style={
                                                                    plantingModeSwitched
                                                                        ? gameMotionIndex(
                                                                              row.index,
                                                                          )
                                                                        : undefined
                                                                }
                                                            >
                                                                <RaisedBedFieldItem
                                                                    raisedBed={
                                                                        raisedBed
                                                                    }
                                                                    isGardenLoading={
                                                                        isGardenLoading
                                                                    }
                                                                    cartPlantItem={
                                                                        cartItemsByPosition.get(
                                                                            positionIndex,
                                                                        ) ??
                                                                        null
                                                                    }
                                                                    gardenId={
                                                                        gardenId
                                                                    }
                                                                    isCartPending={
                                                                        isCartLoading
                                                                    }
                                                                    raisedBedId={
                                                                        raisedBedId
                                                                    }
                                                                    showPlantHistoryBadges={
                                                                        layerPreferences.showPlantHistoryBadges
                                                                    }
                                                                    positionIndex={
                                                                        positionIndex
                                                                    }
                                                                    isDragging={
                                                                        isDragging
                                                                    }
                                                                    plantingCount={
                                                                        plantingCountsByPosition.get(
                                                                            positionIndex,
                                                                        ) ?? 0
                                                                    }
                                                                    detailsHandledByOverlay={advancedSowingPositionIndices.has(
                                                                        positionIndex,
                                                                    )}
                                                                    plantingMode={
                                                                        isPlantingMode
                                                                    }
                                                                />
                                                            </div>
                                                        </div>
                                                        {relationshipIndicatorsByPosition
                                                            .get(positionIndex)
                                                            ?.map(
                                                                (indicator) => (
                                                                    <RaisedBedFieldRelationshipIndicator
                                                                        key={`${indicator.positionIndex.toString()}-${indicator.neighborPositionIndex.toString()}-${indicator.status}-${indicator.showBadge ? 'badge' : 'connector'}`}
                                                                        indicator={
                                                                            indicator
                                                                        }
                                                                        leaving={
                                                                            relationshipLayer.exiting
                                                                        }
                                                                        showBadge={
                                                                            indicator.showBadge
                                                                        }
                                                                    />
                                                                ),
                                                            )}
                                                    </div>
                                                )}
                                            </SortableFieldItem>
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </SortableContext>
            </DndContext>
        </div>
    );
}
