import type { BlockData } from '@gredice/client';
import { autumnAsterPotNames } from '@gredice/js/autumnAsterPots';
import { autumnBlanketBench } from '@gredice/js/autumnBlanketBench';
import { autumnEntranceNames } from '@gredice/js/autumnEntrances';
import { autumnGrassNames } from '@gredice/js/autumnGrasses';
import { autumnLeafPileNames } from '@gredice/js/autumnLeafPiles';
import { autumnShrub } from '@gredice/js/autumnShrub';
import { birdFeeder } from '@gredice/js/birdFeeder';
import { chestnutRoastingCart } from '@gredice/js/chestnutRoastingCart';
import {
    type HorseAppearanceVariant,
    horseAppearanceVariants,
} from '@gredice/js/entityAppearanceVariants';
import { fallenLog } from '@gredice/js/fallenLog';
import { gardenBrazier } from '@gredice/js/gardenBrazier';
import { gardenScarecrow } from '@gredice/js/gardenScarecrow';
import { gardenTeaTable } from '@gredice/js/gardenTeaTable';
import { halloweenAccentNames } from '@gredice/js/halloweenAccents';
import { harvestCrateNames } from '@gredice/js/harvestCrates';
import { harvestPumpkinNames } from '@gredice/js/harvestPumpkins';
import { harvestWheelbarrow } from '@gredice/js/harvestWheelbarrow';
import { hedgehogShelterNames } from '@gredice/js/hedgehogShelter';
import { leafRake } from '@gredice/js/leafRake';
import { pumpkinLanternNames } from '@gredice/js/pumpkinLanterns';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import { seedDryingRack } from '@gredice/js/seedDryingRack';
import { stackedFirewood } from '@gredice/js/stackedFirewood';
import { winterCollectionNames } from '@gredice/js/winterCollection';
import { woodlandArrangementNames } from '@gredice/js/woodlandArrangements';
import { woodlandMushrooms } from '@gredice/js/woodlandMushrooms';
import { getBlockImageUrl } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { Close, Down, Info, Left, Navigate, Up } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { Popper } from '@gredice/ui/Popper';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import {
    type DragEvent as ReactDragEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
    type RefObject,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    BlockOptionsMedallion,
    blockOptionsDropBadgeClassName,
    blockOptionsDropZoneClassName,
} from '../blockOptions/BlockOptionsArt';
import { getBlockOptionsArtTone } from '../blockOptions/blockOptionsArtwork';
import { getPickupPointerMoveCancelDistance } from '../controls/instancedBlockInteractionCore';
import { isUserPlaceableEntityName } from '../entities/ladybugs/environmentAnimalPolicy';
import { arrowSignNames } from '../entities/signageConfig';
import { useBlockData } from '../hooks/useBlockData';
import { useBlockPlace } from '../hooks/useBlockPlace';
import { useCurrentGardenQuery } from '../hooks/useCurrentGarden';
import { isInternalSceneBlockData } from '../internalSceneBlockData';
import {
    itemsHudDropTargetActiveAttribute,
    itemsHudDropTargetAttribute,
} from '../itemsHudDropTarget';
import { KnownPages } from '../knownPages';
import {
    gamePopClassName,
    gamePopOutClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
    gameChipClassName,
    gameChipTabClassName,
    gameSocketClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState, useGameStateStore } from '../useGameState';
import { AutumnArrangementPreview } from './AutumnArrangementPreview';
import { getAutumnItemCollections } from './autumnItemCollections';
import { createHudDragSession, prepareHudTouchDrag } from './hudDragSession';
import {
    getHudEntityPriceText,
    type HudEntityPlacementState,
    useHudEntityPlacementState,
} from './hudEntityPlacementState';
import {
    type HudImagePreload,
    preloadHudImages,
    scheduleHudImagePreload,
} from './hudImagePreload';
import styles from './ItemsHud.module.css';
import { PendingPlacementHud } from './PendingPlacementHud';
import {
    type PendingHudPlacementStart,
    usePendingHudPlacementActive,
    usePendingHudPlacementSupported,
} from './pendingHudPlacement';
import { useBeginPendingHudPlacement } from './useBeginPendingHudPlacement';
import {
    getWinterItemCollections,
    isWinterTrayMonth,
} from './winterItemCollections';

type HudItemEntity = {
    type: 'entity';
    name: string;
    footprintLabel?: string;
};

type HudItemPicker = {
    autumnCollectionId?: string;
    type: 'picker';
    label: string;
    /** A shorter name under the tray socket, when `label` is too long for it. */
    shortLabel?: string;
    imageSrc: string;
    items: HudItem[];
};

type HudItem = HudItemEntity | HudItemPicker | { type: 'separator' };

// Rendered images use the same intrinsic sizes as their preloads, so the
// preloaded `srcset` candidates are the ones the browser picks.
const pickerThumbnailSize = 56;
const entityThumbnailSize = 64;

function getHudImagePreloads(hudItems: HudItem[]) {
    return hudItems.flatMap<HudImagePreload>((item) => {
        if (item.type === 'entity') {
            return [
                {
                    src: getBlockImageUrl(item.name),
                    width: entityThumbnailSize,
                    height: entityThumbnailSize,
                },
            ];
        }

        if (item.type === 'picker') {
            return [
                {
                    src: item.imageSrc,
                    width: pickerThumbnailSize,
                    height: pickerThumbnailSize,
                },
            ];
        }

        return [];
    });
}

function getNextLevelHudImagePreloads(hudItems: HudItem[]) {
    return hudItems.flatMap((item) =>
        item.type === 'picker' ? getHudImagePreloads(item.items) : [],
    );
}

const potItems: HudItemEntity[] = [
    { type: 'entity', name: 'PotLowBowl' },
    { type: 'entity', name: 'PotRoundedBowl' },
    { type: 'entity', name: 'PotBulbousNeck' },
    { type: 'entity', name: 'PotTallTapered' },
    { type: 'entity', name: 'PotHourglass' },
    { type: 'entity', name: 'PotStraightShortTub' },
    { type: 'entity', name: 'PotNarrowFootBowl' },
    { type: 'entity', name: 'PotSquatRidged' },
    { type: 'entity', name: 'PotTallSlenderCone' },
    { type: 'entity', name: 'PotWideLippedCup' },
];

const rockItems: HudItemEntity[] = [
    { type: 'entity', name: 'StoneSmall' },
    { type: 'entity', name: 'StoneMedium' },
    { type: 'entity', name: 'StoneLarge' },
    { type: 'entity', name: 'DesertStoneSmall' },
    { type: 'entity', name: 'DesertStoneMedium' },
    { type: 'entity', name: 'DesertStoneLarge' },
];

const mulchItems: HudItemEntity[] = [
    { type: 'entity', name: 'MulchWood' },
    { type: 'entity', name: 'MulchCoconut' },
    { type: 'entity', name: 'MulchHey' },
];

const treeItems: HudItemEntity[] = [
    { type: 'entity', name: 'PalmTree' },
    { type: 'entity', name: 'Tree' },
    { type: 'entity', name: 'Pine' },
    { type: 'entity', name: 'DeadTreeTall' },
    { type: 'entity', name: 'DeadTreeStump' },
];

const signItems: HudItemEntity[] = [
    ...arrowSignNames.map<HudItemEntity>((name) => ({
        type: 'entity',
        name,
    })),
    { type: 'entity', name: 'WoodenSign' },
];

const lightingItems: HudItemEntity[] = [
    { type: 'entity', name: 'FireflyJar' },
    { type: 'entity', name: 'EnamelGardenLamp' },
    { type: 'entity', name: 'DoubleGardenLightPole' },
    { type: 'entity', name: 'HazelLightArch' },
    { type: 'entity', name: 'RoofTileLantern' },
    { type: 'entity', name: 'WickerGardenLantern' },
    { type: 'entity', name: 'WoodenHandLantern' },
    { type: 'entity', name: 'MoonRainBarrel' },
];

const fenceItems: HudItemEntity[] = [
    { type: 'entity', name: 'Fence' },
    { type: 'entity', name: 'WhiteFence' },
    { type: 'entity', name: 'StoneFence' },
    { type: 'entity', name: 'PolishedStoneFence' },
    { type: 'entity', name: 'FenceGate' },
    { type: 'entity', name: 'WhiteFenceGate' },
    { type: 'entity', name: 'StoneFenceGate' },
    { type: 'entity', name: 'PolishedStoneFenceGate' },
];

const summerItems: HudItemEntity[] = [
    { type: 'entity', name: 'Shade' },
    { type: 'entity', name: 'BeachUmbrella' },
    { type: 'entity', name: 'LemonadeStand' },
    { type: 'entity', name: 'IceCreamCart' },
    { type: 'entity', name: 'SummerHat' },
    { type: 'entity', name: 'BeachTowelStriped' },
    { type: 'entity', name: 'InflatablePoolSmall' },
    { type: 'entity', name: 'BeachChair' },
    { type: 'entity', name: 'BeachBall' },
    { type: 'entity', name: 'SandcastleSmallA' },
];

const furnitureItems: HudItemEntity[] = [
    { type: 'entity', name: 'Stool' },
    { type: 'entity', name: 'WoodenBench' },
    { type: 'entity', name: 'OutletDisplayTable' },
];

const petItems: HudItemEntity[] = [
    { type: 'entity', name: 'BirdHouse' },
    { type: 'entity', name: 'CatPillow' },
    { type: 'entity', name: 'ChickenCoop' },
    { type: 'entity', name: 'DogHouse' },
    { type: 'entity', name: 'PigletPen' },
    { type: 'entity', name: 'RabbitHutch' },
    { type: 'entity', name: 'HorseStable' },
    { type: 'entity', name: 'CowShelter' },
    { type: 'entity', name: 'GoatShelter' },
    { type: 'entity', name: 'SheepFold' },
];

const terrainItems: HudItemPicker[] = [
    {
        type: 'picker',
        label: 'Trava',
        imageSrc: getBlockImageUrl('Block_Grass'),
        items: [
            { type: 'entity', name: 'Block_Grass' },
            { type: 'entity', name: 'Block_Grass_Angle' },
            { type: 'entity', name: 'Block_Grass_Corner' },
            { type: 'entity', name: 'Block_Grass_Reverse_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Zemlja',
        imageSrc: getBlockImageUrl('Block_Ground'),
        items: [
            { type: 'entity', name: 'Block_Ground' },
            { type: 'entity', name: 'Block_Ground_Angle' },
            { type: 'entity', name: 'Block_Ground_Corner' },
            { type: 'entity', name: 'Block_Ground_Reverse_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Suha zemlja',
        imageSrc: getBlockImageUrl('Block_Dry_Ground'),
        items: [
            { type: 'entity', name: 'Block_Dry_Ground' },
            { type: 'entity', name: 'Block_Dry_Ground_Angle' },
            { type: 'entity', name: 'Block_Dry_Ground_Corner' },
            { type: 'entity', name: 'Block_Dry_Ground_Reverse_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Močvara',
        imageSrc: getBlockImageUrl('Block_Swamp_Ground'),
        items: [
            { type: 'entity', name: 'Block_Swamp_Ground' },
            { type: 'entity', name: 'Block_Swamp_Ground_Angle' },
            { type: 'entity', name: 'Block_Swamp_Water' },
        ],
    },
    {
        type: 'picker',
        label: 'Kamen',
        imageSrc: getBlockImageUrl('Block_Stone'),
        items: [
            { type: 'entity', name: 'Block_Stone' },
            { type: 'entity', name: 'Block_Stone_Angle' },
            { type: 'entity', name: 'Block_Stone_Stairs' },
            { type: 'entity', name: 'Block_Stone_Stairs_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Polirani kamen',
        imageSrc: getBlockImageUrl('Block_Polished_Stone'),
        items: [
            { type: 'entity', name: 'Block_Polished_Stone' },
            { type: 'entity', name: 'Block_Polished_Stone_Angle' },
            { type: 'entity', name: 'Block_Polished_Stone_Stairs' },
            {
                type: 'entity',
                name: 'Block_Polished_Stone_Stairs_Corner',
            },
        ],
    },
    {
        type: 'picker',
        label: 'Šljunak',
        imageSrc: getBlockImageUrl('Block_Gravel'),
        items: [
            { type: 'entity', name: 'Block_Gravel' },
            { type: 'entity', name: 'Block_Gravel_Angle' },
        ],
    },
    {
        type: 'picker',
        label: 'Pijesak',
        imageSrc: getBlockImageUrl('Block_Sand'),
        items: [
            { type: 'entity', name: 'Block_Sand' },
            { type: 'entity', name: 'Block_Sand_Angle' },
            { type: 'entity', name: 'Block_Sand_Corner' },
            { type: 'entity', name: 'Block_Sand_Reverse_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Snijeg',
        imageSrc: getBlockImageUrl('Block_Snow'),
        items: [
            { type: 'entity', name: 'Block_Snow' },
            { type: 'entity', name: 'Block_Snow_Angle' },
            { type: 'entity', name: 'Block_Snow_Corner' },
            { type: 'entity', name: 'Block_Snow_Reverse_Corner' },
        ],
    },
    {
        type: 'picker',
        label: 'Voda',
        imageSrc: getBlockImageUrl('Block_Water'),
        items: [{ type: 'entity', name: 'Block_Water' }],
    },
];

const treeGroupEntityNames = new Set([
    ...treeItems.map((item) => item.name),
    'PineAdvent',
]);

const treePickerLabel = 'Drveće';
const treePickerImageSrc = getBlockImageUrl('Tree');
const giftBoxPickerLabel = 'Poklon kutije';
const giftBoxPickerImageSrc = getBlockImageUrl('GiftBox_RedWhite');

const items: HudItem[] = [
    {
        type: 'picker',
        label: 'Gredica 1 × 2',
        shortLabel: 'Gredica',
        imageSrc: getBlockImageUrl('Raised_Bed'),
        items: [
            {
                type: 'entity',
                name: 'Raised_Bed',
                footprintLabel: '1 × 2',
            },
        ],
    },
    { type: 'separator' },
    {
        type: 'picker',
        label: 'Alat',
        imageSrc: getBlockImageUrl('GardenBox'),
        items: [
            { type: 'entity', name: 'Bucket' },
            { type: 'entity', name: 'WateringCan' },
            { type: 'entity', name: 'PaintRoller' },
            { type: 'entity', name: 'Composter' },
            { type: 'entity', name: 'GardenBox' },
            { type: 'entity', name: 'ShovelSmall' },
        ],
    },
    {
        type: 'picker',
        label: 'Dekoracija',
        imageSrc: getBlockImageUrl('Tree'),
        items: [
            { type: 'entity', name: gardenScarecrow.name },
            { type: 'entity', name: autumnShrub.name },
            { type: 'entity', name: seasonalMaple.name },
            { type: 'entity', name: woodlandMushrooms.name },
            { type: 'entity', name: leafRake.name },
            { type: 'entity', name: stackedFirewood.name },
            { type: 'entity', name: seedDryingRack.name },
            { type: 'entity', name: birdFeeder.name },
            ...hedgehogShelterNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            { type: 'entity', name: gardenBrazier.name },
            { type: 'entity', name: gardenTeaTable.name },
            { type: 'entity', name: fallenLog.name },
            {
                type: 'entity',
                name: chestnutRoastingCart.name,
                footprintLabel: '2 × 1',
            },
            {
                type: 'entity',
                name: autumnBlanketBench.name,
                footprintLabel: '2 × 1',
            },
            ...autumnEntranceNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            ...halloweenAccentNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            ...pumpkinLanternNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            ...woodlandArrangementNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            ...autumnGrassNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            ...autumnLeafPileNames.map(
                (name) => ({ type: 'entity', name }) satisfies HudItemEntity,
            ),
            {
                type: 'entity',
                name: harvestWheelbarrow.name,
                footprintLabel: '2 × 1',
            },
            ...autumnAsterPotNames.map(
                (name): HudItem => ({ type: 'entity', name }),
            ),
            ...harvestCrateNames.map(
                (name): HudItem => ({ type: 'entity', name }),
            ),
            {
                type: 'picker',
                label: 'Posude',
                imageSrc: getBlockImageUrl('PotRoundedBowl'),
                items: potItems,
            },
            {
                type: 'picker',
                label: 'Kamenje',
                imageSrc: getBlockImageUrl('StoneMedium'),
                items: rockItems,
            },
            {
                type: 'picker',
                label: 'Malč',
                imageSrc: getBlockImageUrl('MulchWood'),
                items: mulchItems,
            },
            {
                type: 'picker',
                label: treePickerLabel,
                imageSrc: treePickerImageSrc,
                items: treeItems,
            },
            {
                type: 'picker',
                label: 'Znakovi',
                imageSrc: getBlockImageUrl('ArrowSignWhiteRight'),
                items: signItems,
            },
            {
                type: 'picker',
                label: 'Rasvjeta',
                imageSrc: getBlockImageUrl('FireflyJar'),
                items: lightingItems,
            },
            {
                type: 'picker',
                label: 'Ljeto',
                imageSrc: getBlockImageUrl('BeachUmbrella'),
                items: summerItems,
            },
            {
                type: 'picker',
                label: 'Namještaj',
                imageSrc: getBlockImageUrl('WoodenBench'),
                items: furnitureItems,
            },
            {
                type: 'picker',
                label: 'Ljubimci',
                imageSrc: getBlockImageUrl('DogHouse'),
                items: petItems,
            },
            {
                type: 'picker',
                label: 'Ograde',
                imageSrc: getBlockImageUrl('Fence'),
                items: fenceItems,
            },
            { type: 'entity', name: 'SmallWoodenBridge' },
            { type: 'entity', name: 'WoodenWalkway' },
            { type: 'entity', name: 'StoneWalkway' },
            { type: 'entity', name: 'FishingBoat' },
            { type: 'entity', name: 'WaterWell' },
            { type: 'entity', name: 'Bush' },
            { type: 'entity', name: 'Tulip' },
            { type: 'entity', name: 'Sunflower' },
            { type: 'entity', name: 'Rose' },
            { type: 'entity', name: 'CactusBarrel' },
            { type: 'entity', name: 'CactusColumnCluster' },
            { type: 'entity', name: 'CactusPricklyPear' },
        ],
    },
    {
        type: 'picker',
        label: 'Blokovi',
        imageSrc: getBlockImageUrl('Block_Icon_GroundOverGrass'),
        items: terrainItems,
    },
];

const sandboxHiddenEntityNames = new Set(['GardenBox']);
const sandboxPickerImageSrcByLabel = new Map([
    ['Alat', getBlockImageUrl('WateringCan')],
]);
const hudDragClickSuppressionDuration = 300;

type HudDragOptions = {
    onHudDragEnd?: (sessionId: symbol) => void;
    onHudDragStart?: (sessionId: symbol) => void;
    pickerCloseSignal?: AbortSignal;
    pickerScrollRef?: RefObject<HTMLDivElement | null>;
};

type HudDragSession = {
    activated: boolean;
    element: HTMLElement;
    listeners: AbortController;
    onHudDragEnd: HudDragOptions['onHudDragEnd'];
    placement: ReturnType<typeof createHudDragSession>;
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
    touch: ReturnType<typeof prepareHudTouchDrag> | null;
};

type HudDragClickSuppression = {
    button: number;
    expiresAt: number;
    pointerId: number;
};

function releasePointerCapture(element: HTMLElement, pointerId: number) {
    try {
        if (element.hasPointerCapture(pointerId)) {
            element.releasePointerCapture(pointerId);
        }
    } catch {
        // Synthetic test events do not always create a browser pointer capture.
    }
}

function useHudEntityDragPlacement({
    blockName,
    enabled,
    onHudDragEnd,
    onHudDragStart,
    pickerCloseSignal,
    pickerScrollRef,
    variant,
}: HudDragOptions & {
    blockName: string;
    enabled: boolean;
    variant?: number;
}) {
    const sessionRef = useRef<HudDragSession | null>(null);
    const suppressedClickRef = useRef<HudDragClickSuppression | null>(null);
    const store = useGameStateStore();

    const cleanupSession = useCallback(() => {
        const session = sessionRef.current;
        sessionRef.current = null;
        if (session) {
            session.listeners.abort();
            releasePointerCapture(session.element, session.pointerId);
        }
        return session;
    }, []);

    const cancelSession = useCallback(() => {
        const session = cleanupSession();
        if (!session?.activated) {
            return;
        }

        session.placement.cancel();
        session.onHudDragEnd?.(session.placement.id);
    }, [cleanupSession]);

    const attachSocket = useCallback(
        (element: HTMLButtonElement | null) => {
            if (!element) {
                return;
            }

            // Register before touchstart so the first move after a hold can
            // stop native scrolling, even before crossing the drag threshold.
            const handleTouchMove = (event: TouchEvent) => {
                if (sessionRef.current?.touch?.ready && event.cancelable) {
                    event.preventDefault();
                }
            };
            element.addEventListener('touchmove', handleTouchMove, {
                passive: false,
            });
            return () => {
                element.removeEventListener('touchmove', handleTouchMove);
                if (sessionRef.current?.element === element) {
                    cancelSession();
                }
                suppressedClickRef.current = null;
            };
        },
        [cancelSession],
    );

    const handlePointerMove = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            const pointer = {
                clientX: event.clientX,
                clientY: event.clientY,
                pointerId: event.pointerId,
            };

            if (!session.activated) {
                const distance = Math.hypot(
                    event.clientX - session.startClientX,
                    event.clientY - session.startClientY,
                );
                if (
                    distance <=
                    getPickupPointerMoveCancelDistance(session.pointerType)
                ) {
                    return;
                }
                // Moving before the hold finishes gives the whole swipe to
                // the grid, even if the finger pauses or changes direction.
                if (session.touch && !session.touch.ready) {
                    cancelSession();
                    return;
                }

                session.activated = true;
                session.placement.begin({
                    blockName,
                    pointerType: session.pointerType,
                    variant,
                    ...pointer,
                });
                onHudDragStart?.(session.placement.id);
            } else if (!session.placement.update(pointer)) {
                return;
            }

            event.preventDefault();
        },
        [blockName, cancelSession, onHudDragStart, variant],
    );

    const handlePointerUp = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            cleanupSession();
            if (!session.activated) {
                return;
            }

            const didRequestDrop = session.placement.drop({
                clientX: event.clientX,
                clientY: event.clientY,
                pointerId: event.pointerId,
            });
            if (didRequestDrop) {
                suppressedClickRef.current = {
                    button: event.button,
                    expiresAt:
                        performance.now() + hudDragClickSuppressionDuration,
                    pointerId: event.pointerId,
                };
                event.preventDefault();
            }
            session.onHudDragEnd?.(session.placement.id);
        },
        [cleanupSession],
    );

    const handlePointerCancel = useCallback(
        (event: PointerEvent) => {
            if (sessionRef.current?.pointerId === event.pointerId) {
                cancelSession();
            }
        },
        [cancelSession],
    );

    const handlePointerDown = useCallback(
        (event: ReactPointerEvent<HTMLButtonElement>) => {
            if (
                event.button !== 0 ||
                event.isPrimary === false ||
                sessionRef.current
            ) {
                return;
            }

            const suppressedClick = suppressedClickRef.current;
            if (
                suppressedClick?.pointerId === event.pointerId &&
                suppressedClick.button === event.button
            ) {
                suppressedClickRef.current = null;
            }
            if (!enabled || pickerCloseSignal?.aborted) {
                return;
            }

            const element = event.currentTarget;
            try {
                element.setPointerCapture(event.pointerId);
            } catch {
                // Pointer capture is best-effort for browser-driven drags.
            }

            const listeners = new AbortController();
            const { signal } = listeners;
            const session = {
                activated: false,
                element,
                listeners,
                onHudDragEnd,
                placement: createHudDragSession(store),
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                startClientX: event.clientX,
                startClientY: event.clientY,
                touch:
                    event.pointerType === 'touch'
                        ? prepareHudTouchDrag(
                              element,
                              pickerScrollRef?.current,
                              signal,
                          )
                        : null,
            };
            sessionRef.current = session;
            window.addEventListener('pointermove', handlePointerMove, {
                passive: false,
                signal,
            });
            window.addEventListener('pointerup', handlePointerUp, { signal });
            window.addEventListener('pointercancel', handlePointerCancel, {
                signal,
            });
            element.addEventListener(
                'lostpointercapture',
                handlePointerCancel,
                {
                    signal,
                },
            );
            pickerCloseSignal?.addEventListener('abort', cancelSession, {
                signal,
            });
        },
        [
            cancelSession,
            enabled,
            handlePointerCancel,
            handlePointerMove,
            handlePointerUp,
            onHudDragEnd,
            pickerCloseSignal,
            pickerScrollRef,
            store,
        ],
    );

    const handleClickCapture = useCallback(
        (event: ReactMouseEvent<HTMLElement>) => {
            const suppressedClick = suppressedClickRef.current;
            if (!suppressedClick) {
                return;
            }
            if (performance.now() >= suppressedClick.expiresAt) {
                suppressedClickRef.current = null;
                return;
            }
            if (
                event.detail === 0 ||
                event.button !== suppressedClick.button ||
                !('pointerId' in event.nativeEvent) ||
                event.nativeEvent.pointerId !== suppressedClick.pointerId
            ) {
                return;
            }

            // Pointer capture can deliver a click to the socket after a drop.
            // Intercept it before the popover trigger handles the click.
            suppressedClickRef.current = null;
            event.preventDefault();
            event.stopPropagation();
        },
        [],
    );

    const handleNativeDragStart = useCallback(
        (event: ReactDragEvent<HTMLElement>) => {
            event.preventDefault();
        },
        [],
    );

    return {
        className: enabled
            ? cx(
                  'cursor-grab select-none active:cursor-grabbing',
                  pickerScrollRef ? 'touch-pan-y' : 'touch-none',
              )
            : '',
        onClickCapture: handleClickCapture,
        onDragStart: handleNativeDragStart,
        onPointerDown: handlePointerDown,
        ref: attachSocket,
    };
}

function collectEntityNames(hudItems: HudItem[], names = new Set<string>()) {
    for (const item of hudItems) {
        if (item.type === 'entity') {
            names.add(item.name);
        } else if (item.type === 'picker') {
            collectEntityNames(item.items, names);
        }
    }

    return names;
}

const defaultHudEntityNames = new Set([
    ...collectEntityNames(items),
    ...harvestPumpkinNames,
    ...winterCollectionNames,
]);

function getSandboxExtraItemsByPicker(
    blockData: BlockData[] | null | undefined,
) {
    const extraItemsByPicker: Record<
        'Blokovi' | 'Dekoracija' | 'Drvece' | 'PoklonKutije',
        HudItemEntity[]
    > = {
        Blokovi: [],
        Dekoracija: [],
        Drvece: [],
        PoklonKutije: [],
    };

    if (!blockData) {
        return extraItemsByPicker;
    }

    const names = new Set<string>();

    for (const block of blockData) {
        const name = block.information.name;

        if (
            !isUserPlaceableEntityName(name) ||
            defaultHudEntityNames.has(name) ||
            names.has(name) ||
            sandboxHiddenEntityNames.has(name)
        ) {
            continue;
        }

        names.add(name);
        if (name.startsWith('Block_')) {
            extraItemsByPicker.Blokovi.push({ type: 'entity', name });
        } else if (name.startsWith('GiftBox_')) {
            extraItemsByPicker.PoklonKutije.push({ type: 'entity', name });
        } else if (treeGroupEntityNames.has(name)) {
            extraItemsByPicker.Drvece.push({ type: 'entity', name });
        } else {
            extraItemsByPicker.Dekoracija.push({ type: 'entity', name });
        }
    }

    return extraItemsByPicker;
}

function addItemsToNestedPicker({
    hudItems,
    label,
    imageSrc,
    extraItems,
}: {
    hudItems: HudItem[];
    label: string;
    imageSrc: string;
    extraItems: HudItemEntity[];
}): HudItem[] {
    if (extraItems.length === 0) {
        return hudItems;
    }

    let foundPicker = false;
    const nextItems = hudItems.map((item) => {
        if (item.type !== 'picker' || item.label !== label) {
            return item;
        }

        foundPicker = true;
        return {
            ...item,
            items: [...item.items, ...extraItems],
        };
    });

    if (foundPicker) {
        return nextItems;
    }

    return [
        ...nextItems,
        {
            type: 'picker',
            label,
            imageSrc,
            items: extraItems,
        },
    ];
}

function getTerrainItemsWithSandboxExtras(
    hudItems: HudItem[],
    extraItems: HudItemEntity[],
) {
    const looseItems = new Set(extraItems);
    const groupedItems = hudItems.map((picker) => {
        if (picker.type !== 'picker') {
            return picker;
        }

        const variants = [...looseItems].filter((extra) =>
            picker.items.some(
                (item) =>
                    item.type === 'entity' &&
                    extra.name.startsWith(`${item.name}_`),
            ),
        );
        for (const variant of variants) {
            looseItems.delete(variant);
        }
        return variants.length > 0
            ? { ...picker, items: [...picker.items, ...variants] }
            : picker;
    });

    return [...groupedItems, ...looseItems];
}

function getDecorationItemsWithSandboxExtras({
    decorationItems,
    treeExtraItems,
    giftBoxItems,
    decorationExtraItems,
}: {
    decorationItems: HudItem[];
    treeExtraItems: HudItemEntity[];
    giftBoxItems: HudItemEntity[];
    decorationExtraItems: HudItemEntity[];
}): HudItem[] {
    const itemsWithTreeExtras = addItemsToNestedPicker({
        hudItems: decorationItems,
        label: treePickerLabel,
        imageSrc: treePickerImageSrc,
        extraItems: treeExtraItems,
    });

    const itemsWithGiftBoxes = addItemsToNestedPicker({
        hudItems: itemsWithTreeExtras,
        label: giftBoxPickerLabel,
        imageSrc: giftBoxPickerImageSrc,
        extraItems: giftBoxItems,
    });

    return [...itemsWithGiftBoxes, ...decorationExtraItems];
}

function filterUserPlaceableHudItems(hudItems: HudItem[]): HudItem[] {
    return hudItems.flatMap<HudItem>((item) => {
        if (item.type === 'entity') {
            return isUserPlaceableEntityName(item.name) ? [item] : [];
        }

        if (item.type === 'picker') {
            return [
                {
                    ...item,
                    items: filterUserPlaceableHudItems(item.items),
                },
            ];
        }

        return [item];
    });
}

function getSandboxHudItems(hudItems: HudItem[]): HudItem[] {
    return hudItems.flatMap<HudItem>((item) => {
        if (item.type === 'entity') {
            return sandboxHiddenEntityNames.has(item.name) ||
                !isUserPlaceableEntityName(item.name)
                ? []
                : [item];
        }

        if (item.type === 'picker') {
            const imageSrc =
                sandboxPickerImageSrcByLabel.get(item.label) ?? item.imageSrc;

            return [
                {
                    ...item,
                    imageSrc,
                    items: getSandboxHudItems(item.items),
                },
            ];
        }

        return [item];
    });
}

function getCollectionEntityItem(
    name: string,
    blockData: BlockData[] | null | undefined,
): HudItemEntity {
    const block = blockData?.find((block) => block.information.name === name);
    const width = block?.attributes.spanWidth ?? 1;
    const depth = block?.attributes.spanDepth ?? 1;
    return {
        type: 'entity',
        name,
        ...(width > 1 || depth > 1
            ? { footprintLabel: `${width} × ${depth}` }
            : {}),
    };
}

function getHudItems({
    blockData,
    isSandbox,
    winterTray,
}: {
    blockData: BlockData[] | null | undefined;
    isSandbox: boolean;
    winterTray: boolean;
}) {
    const autumnPickers: HudItemPicker[] = getAutumnItemCollections({
        blockData,
        isSandbox,
    }).map((collection) => ({
        type: 'picker',
        label: collection.label,
        autumnCollectionId: collection.id,
        imageSrc: getBlockImageUrl(collection.entityNames[0]),
        items: collection.entityNames.map((name) =>
            getCollectionEntityItem(name, blockData),
        ),
    }));
    const winterPickers: HudItemPicker[] = getWinterItemCollections({
        blockData,
        isSandbox,
    }).map(({ label, entityNames }) => ({
        type: 'picker',
        label,
        imageSrc: getBlockImageUrl(entityNames[0]),
        items: entityNames.map((name) =>
            getCollectionEntityItem(name, blockData),
        ),
    }));
    // A phone has room for one season in its tray. The other one is a group
    // among the decorations, beside the summer.
    const [traySeason, otherSeason] = [
        { label: 'Jesen', items: autumnPickers },
        { label: 'Zima', items: winterPickers },
    ]
        .filter((season) => season.items.length > 0)
        .map(
            (season): HudItemPicker => ({
                ...season,
                type: 'picker',
                imageSrc: season.items[0].imageSrc,
            }),
        )
        .sort((a, b) =>
            winterTray
                ? Number(b.label === 'Zima') - Number(a.label === 'Zima')
                : 0,
        );
    const seasonalItems = items.flatMap<HudItem>((item) =>
        item.type === 'picker' && item.label === 'Dekoracija' && traySeason
            ? [
                  otherSeason
                      ? {
                            ...item,
                            items: item.items.flatMap((group) =>
                                group.type === 'picker' &&
                                group.label === 'Ljeto'
                                    ? [group, otherSeason]
                                    : [group],
                            ),
                        }
                      : item,
                  traySeason,
              ]
            : [item],
    );
    // Only expose this release's picker when its catalogue rows are available.
    // Local sandbox data can preview the deployed models without a live sale.
    const pumpkinItems = harvestPumpkinNames.filter((name) =>
        blockData?.some(
            (block) =>
                block.information.name === name &&
                !isInternalSceneBlockData(block),
        ),
    );
    const releasedItems = seasonalItems.map<HudItem>((item) =>
        item.type === 'picker' &&
        item.label === 'Dekoracija' &&
        pumpkinItems.length > 0
            ? {
                  ...item,
                  items: [
                      ...item.items,
                      {
                          type: 'picker',
                          label: 'Ukrasne bundeve',
                          imageSrc: getBlockImageUrl(pumpkinItems[0]),
                          items: pumpkinItems.map((name) => ({
                              type: 'entity',
                              name,
                          })),
                      },
                  ],
              }
            : item,
    );
    const userPlaceableItems = filterUserPlaceableHudItems(releasedItems);

    if (!isSandbox) {
        return userPlaceableItems;
    }

    const sandboxItems = getSandboxHudItems(userPlaceableItems);
    const sandboxExtraItemsByPicker = getSandboxExtraItemsByPicker(blockData);
    if (
        sandboxExtraItemsByPicker.Blokovi.length === 0 &&
        sandboxExtraItemsByPicker.Dekoracija.length === 0 &&
        sandboxExtraItemsByPicker.Drvece.length === 0 &&
        sandboxExtraItemsByPicker.PoklonKutije.length === 0
    ) {
        return sandboxItems;
    }

    return sandboxItems.map((item) => {
        if (item.type !== 'picker') {
            return item;
        }

        if (item.label === 'Blokovi') {
            return {
                ...item,
                items: getTerrainItemsWithSandboxExtras(
                    item.items,
                    sandboxExtraItemsByPicker.Blokovi,
                ),
            };
        }

        if (item.label === 'Dekoracija') {
            return {
                ...item,
                items: getDecorationItemsWithSandboxExtras({
                    decorationItems: item.items,
                    treeExtraItems: sandboxExtraItemsByPicker.Drvece,
                    giftBoxItems: sandboxExtraItemsByPicker.PoklonKutije,
                    decorationExtraItems: sandboxExtraItemsByPicker.Dekoracija,
                }),
            };
        }

        return item;
    });
}

type HudEntityPlacementActionOptions = {
    entityPlacement: HudEntityPlacementState;
    name: string;
    onPlaced?: () => void;
    /** Called as soon as the purchase is sent, before the server answers. */
    onPlacementRequested?: () => void;
    onSelectionRequired?: () => void;
    variant?: number;
};

/**
 * Buys and places one item at once, near the camera target: the tap path
 * of the tray, shared by the price chip and the details card.
 */
function useHudEntityPlacementAction({
    entityPlacement,
    name,
    onPlaced,
    onPlacementRequested,
    onSelectionRequired,
    variant,
}: HudEntityPlacementActionOptions) {
    const placeBlock = useBlockPlace();
    const requiresVariantSelection =
        name === horseAppearanceVariants.entityName;

    function placeEntity() {
        if (!entityPlacement.availability.canPlace) {
            return;
        }

        if (requiresVariantSelection && variant === undefined) {
            onSelectionRequired?.();
            return;
        }

        placeBlock.mutate(
            {
                blockName: name,
                variant,
            },
            { onSuccess: onPlaced },
        );
        onPlacementRequested?.();
    }

    return { placeEntity, requiresVariantSelection };
}

function PlaceEntityButton({
    entityPlacement,
    name,
    onPlaced,
    onPlacementRequested,
    variant,
}: Omit<HudEntityPlacementActionOptions, 'onSelectionRequired'>) {
    const { availability, isSandbox } = entityPlacement;
    const { placeEntity, requiresVariantSelection } =
        useHudEntityPlacementAction({
            entityPlacement,
            name,
            onPlaced,
            onPlacementRequested,
            variant,
        });

    const {
        availabilityMessage,
        hasEnoughSunflowers,
        insufficientSunflowersMessage,
        isAvailableNow,
        isPlaceable,
        sunflowerPrice,
    } = availability;

    return (
        <Stack spacing={1}>
            <Button
                className="justify-between"
                onClick={placeEntity}
                size="md"
                variant="soft"
                disabled={
                    !isPlaceable ||
                    !isAvailableNow ||
                    !hasEnoughSunflowers ||
                    (requiresVariantSelection && variant === undefined)
                }
                endDecorator={
                    <Row
                        className={cx(
                            'rounded-full p-1 gap border border-primary/15 bg-primary/15 text-primary w-fit pr-2',
                            !isSandbox && !sunflowerPrice && 'pl-2',
                        )}
                    >
                        <SunflowerText>
                            {getHudEntityPriceText(availability, isSandbox)}
                        </SunflowerText>
                    </Row>
                }
            >
                <span className="self-center">Postavi</span>
            </Button>
            {requiresVariantSelection && variant === undefined ? (
                <Typography level="body3" className="text-muted-foreground">
                    Odaberi boju dlake prije postavljanja.
                </Typography>
            ) : null}
            {availabilityMessage && (
                <Typography level="body3" className="text-muted-foreground">
                    {availabilityMessage}
                </Typography>
            )}
            {insufficientSunflowersMessage && (
                <Typography level="body3" className="text-muted-foreground">
                    {insufficientSunflowersMessage}
                </Typography>
            )}
        </Stack>
    );
}

/**
 * The sunflower price on a socket's corner. Tapping it buys and places the
 * item straight away, like "Postavi" in the details card.
 */
function PlaceEntityPriceChip({
    entityPlacement,
    name,
    onPlaced,
    onPlacementRequested,
    onSelectionRequired,
    variant,
}: HudEntityPlacementActionOptions) {
    const { availability, isSandbox } = entityPlacement;
    const { placeEntity, requiresVariantSelection } =
        useHudEntityPlacementAction({
            entityPlacement,
            name,
            onPlaced,
            onPlacementRequested,
            onSelectionRequired,
            variant,
        });

    if (!availability.isPlaceable) return null;

    return (
        <button
            type="button"
            className={cx(gameChipClassName, styles.priceChip, 'inline-flex')}
            disabled={
                !availability.isAvailableNow ||
                !availability.hasEnoughSunflowers
            }
            onClick={placeEntity}
        >
            <SunflowerText>
                {getHudEntityPriceText(availability, isSandbox)}
            </SunflowerText>
            {requiresVariantSelection && variant === undefined ? (
                <span className="sr-only">Odaberi dlaku</span>
            ) : null}
        </button>
    );
}

function HorseCoatPicker({
    selectedVariant,
    onChange,
}: {
    selectedVariant: HorseAppearanceVariant | null;
    onChange: (variant: HorseAppearanceVariant) => void;
}) {
    return (
        <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-1 text-sm font-semibold">Boja dlake</legend>
            <div className="grid min-w-0 grid-cols-2 gap-2">
                {horseAppearanceVariants.variants.map((variant) => (
                    <label
                        key={variant.id}
                        className={cx(
                            'flex min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-lg border p-2 text-xs transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
                            selectedVariant === variant.value
                                ? 'border-primary bg-primary/10'
                                : 'border-border hover:bg-primary/5',
                        )}
                    >
                        <input
                            type="radio"
                            name="horse-coat"
                            value={variant.value}
                            checked={selectedVariant === variant.value}
                            onChange={() => onChange(variant.value)}
                            className="sr-only"
                        />
                        <span
                            aria-hidden="true"
                            className="size-5 shrink-0 rounded-full border border-black/15 shadow-inner"
                            style={{
                                background: `linear-gradient(135deg, ${variant.coatColor} 0 64%, ${variant.maneColor} 64%)`,
                            }}
                        />
                        <span
                            className="min-w-0 truncate"
                            title={variant.label}
                        >
                            {variant.label}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

type HudTapPlacementStart = Omit<PendingHudPlacementStart, 'cell' | 'onCancel'>;

type EntityItemProps = HudItemEntity &
    HudDragOptions & {
        pickerLayout?: ItemsHudLayout;
        /** Called as soon as the item is bought and placed with a tap. */
        onPlacementRequested?: () => void;
        /**
         * Tap-then-confirm placement (phones): a touch or pen tap on the
         * socket shows the item in the garden instead of its details, once
         * it can be placed. A mouse click or the keyboard still opens them.
         */
        onTapPlacement?: (start: HudTapPlacementStart) => void;
    };

function isTapPlacementPointerType(pointerType: string | null) {
    return pointerType === 'touch' || pointerType === 'pen';
}

/**
 * An item as a socket with its price chip. It shows no name: the picture
 * says what it is, the socket's accessible name and tooltip carry the name
 * and its details card opens on a tap.
 */

export function EntityItem({
    footprintLabel,
    name,
    onHudDragEnd,
    onHudDragStart,
    onPlacementRequested,
    onTapPlacement,
    pickerLayout,
    pickerCloseSignal,
    pickerScrollRef,
}: EntityItemProps) {
    const [open, setOpen] = useState(false);
    const [horseVariant, setHorseVariant] =
        useState<HorseAppearanceVariant | null>(null);
    const isHorse = name === horseAppearanceVariants.entityName;
    const entityPlacement = useHudEntityPlacementState(name);
    const canStartPlacement =
        (entityPlacement?.availability.canPlace ?? false) &&
        (!isHorse || horseVariant !== null);
    const dragPlacement = useHudEntityDragPlacement({
        blockName: name,
        enabled: canStartPlacement,
        onHudDragEnd,
        onHudDragStart,
        pickerCloseSignal,
        pickerScrollRef,
        variant: horseVariant ?? undefined,
    });
    const pressPointerTypeRef = useRef<string | null>(null);

    if (!entityPlacement) return null;

    const handleSocketPointerDown = (
        event: ReactPointerEvent<HTMLButtonElement>,
    ) => {
        pressPointerTypeRef.current = event.pointerType;
        dragPlacement.onPointerDown(event);
    };
    const handleSocketClickCapture = (event: ReactMouseEvent<HTMLElement>) => {
        dragPlacement.onClickCapture(event);
        const pointerType = pressPointerTypeRef.current;
        pressPointerTypeRef.current = null;
        if (
            !onTapPlacement ||
            !canStartPlacement ||
            event.isPropagationStopped() ||
            event.detail === 0 ||
            !isTapPlacementPointerType(pointerType)
        ) {
            return;
        }

        // Before the details card's trigger sees the tap.
        event.preventDefault();
        event.stopPropagation();
        onTapPlacement({
            blockName: name,
            variant: horseVariant ?? undefined,
        });
    };

    const { block } = entityPlacement;
    const displayLabel = footprintLabel
        ? `${block.information.label} ${footprintLabel}`
        : block.information.label;
    const handlePlaced = () => {
        if (isHorse) {
            setHorseVariant(null);
            setOpen(false);
        }
    };

    return (
        <div className="flex flex-col items-center">
            <div className="relative">
                <Popper
                    open={open}
                    // Start level with the socket and shift up only to
                    // clear the bottom edge. A start alignment can flip
                    // above the row and cover the title and Natrag.
                    side={pickerLayout === 'flyout' ? 'right' : undefined}
                    alignOffset={({ side, anchor, positioner }) =>
                        pickerLayout === 'flyout' &&
                        (side === 'right' || side === 'left')
                            ? (positioner.height - anchor.height) / 2
                            : 0
                    }
                    // Room for the tail, which points at the socket. The
                    // edge gap stays the 8 px the phone-wide card leaves.
                    sideOffset={24}
                    collisionPadding={8}
                    arrow={
                        <span
                            className={styles.detailsTail}
                            data-items-details-tail
                        />
                    }
                    arrowPadding={20}
                    onOpenChange={(open) => setOpen(open)}
                    data-items-hud-surface="true"
                    className={cx(
                        gameCardClassName,
                        'relative p-3',
                        isHorse
                            ? 'w-[calc(100vw-1rem)] max-w-md'
                            : 'w-fit max-w-xs md:w-80',
                    )}
                    trigger={
                        <button
                            type="button"
                            aria-label={displayLabel}
                            title={displayLabel}
                            className={cx(
                                gameSocketClassName,
                                styles.itemSocket,
                                'size-[76px] md:size-[68px]',
                                dragPlacement.className || 'cursor-pointer',
                            )}
                            data-items-hud-entity={name}
                            ref={dragPlacement.ref}
                            onClickCapture={handleSocketClickCapture}
                            onDragStart={dragPlacement.onDragStart}
                            onPointerDown={handleSocketPointerDown}
                        >
                            <Image
                                src={getBlockImageUrl(name)}
                                alt={displayLabel}
                                className="size-[58px] md:size-[54px]"
                                draggable={false}
                                width={entityThumbnailSize}
                                height={entityThumbnailSize}
                            />
                        </button>
                    }
                >
                    <Stack>
                        <Row spacing={isHorse ? 2 : 4} alignItems="start">
                            <Image
                                src={getBlockImageUrl(name)}
                                alt={displayLabel}
                                width={96}
                                height={96}
                                className={cx(
                                    'z-10 shrink-0 rounded-lg border',
                                    isHorse ? 'size-16 sm:size-24' : 'size-24',
                                )}
                            />
                            <Stack spacing={2} className="w-full min-w-0">
                                <Typography semiBold>{displayLabel}</Typography>
                                <Typography level="body2">
                                    {block.information.shortDescription}
                                </Typography>
                                {isHorse ? (
                                    <HorseCoatPicker
                                        selectedVariant={horseVariant}
                                        onChange={setHorseVariant}
                                    />
                                ) : null}
                                <PlaceEntityButton
                                    entityPlacement={entityPlacement}
                                    name={name}
                                    variant={horseVariant ?? undefined}
                                    onPlaced={handlePlaced}
                                    onPlacementRequested={onPlacementRequested}
                                />
                                <Link
                                    href={KnownPages.GrediceBlock(
                                        block.information.label,
                                    )}
                                    target="_blank"
                                    className="self-center"
                                >
                                    <Button
                                        variant="link"
                                        className="text-primary"
                                        startDecorator={
                                            <Info className="size-4" />
                                        }
                                    >
                                        Više informacija
                                    </Button>
                                </Link>
                            </Stack>
                        </Row>
                    </Stack>
                </Popper>
                <PlaceEntityPriceChip
                    entityPlacement={entityPlacement}
                    name={name}
                    variant={horseVariant ?? undefined}
                    onPlaced={handlePlaced}
                    onPlacementRequested={onPlacementRequested}
                    onSelectionRequired={() => setOpen(true)}
                />
            </div>
        </div>
    );
}

function useHudPickerImagePreload(picker: HudItemPicker) {
    const imagePreloads = useMemo(
        () => getHudImagePreloads(picker.items),
        [picker.items],
    );

    return useCallback(() => preloadHudImages(imagePreloads), [imagePreloads]);
}

/**
 * A group of items as a socket in the grid; it opens the group. Unlike an
 * item it keeps its name under the socket: a group, like an autumn
 * collection, cannot be told from one picture and has no details card.
 */
function SubPickerSocket({
    picker,
    onOpen,
}: {
    picker: HudItemPicker;
    onOpen: () => void;
}) {
    const preloadPickerImages = useHudPickerImagePreload(picker);

    return (
        <div className="flex flex-col items-center gap-1">
            <button
                type="button"
                aria-label={picker.label}
                className={cx(
                    gameSocketClassName,
                    styles.itemSocket,
                    'size-[76px] cursor-pointer md:size-[68px]',
                )}
                onClick={onOpen}
                onFocus={preloadPickerImages}
                onPointerEnter={preloadPickerImages}
                onTouchStart={preloadPickerImages}
            >
                <Image
                    src={picker.imageSrc}
                    alt={picker.label}
                    className="size-[52px] md:size-12"
                    draggable={false}
                    width={pickerThumbnailSize}
                    height={pickerThumbnailSize}
                />
                <span
                    aria-hidden="true"
                    className={cx(styles.groupBadge, 'grid')}
                >
                    <Navigate className="size-3" strokeWidth={3.4} />
                </span>
            </button>
            <span
                aria-hidden="true"
                data-items-picker-group-label
                className={cx(
                    styles.itemName,
                    'line-clamp-2 w-[76px] text-xs leading-[14px] md:w-[72px] md:text-[11px] md:leading-[13px]',
                )}
            >
                {picker.label}
            </span>
        </div>
    );
}

/** A group of items as a filter chip above the grid; pressed while open. */
function SubPickerChip({
    picker,
    pressed,
    onToggle,
}: {
    picker: HudItemPicker;
    pressed: boolean;
    onToggle: () => void;
}) {
    const preloadPickerImages = useHudPickerImagePreload(picker);

    return (
        <button
            type="button"
            aria-pressed={pressed}
            className={gameChipTabClassName}
            data-items-picker-group-label
            onClick={onToggle}
            onFocus={preloadPickerImages}
            onPointerEnter={preloadPickerImages}
            onTouchStart={preloadPickerImages}
        >
            {picker.label}
        </button>
    );
}

const flyoutTailInset = 26;

/**
 * The flyout's tail. It follows the socket even when the flyout is pushed
 * aside at a screen edge: the positioner writes the socket's offset into
 * `--transform-origin` every time it moves the flyout.
 */
function ItemsFlyoutTail() {
    const tailRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const tail = tailRef.current;
        const popup = tail?.parentElement;
        const positioner = popup?.parentElement;
        if (!tail || !popup || !positioner) {
            return;
        }

        const followSocket = () => {
            const [crossOrigin = ''] = positioner.style
                .getPropertyValue('--transform-origin')
                .trim()
                .split(/\s+/u);
            const offset = Number.parseFloat(crossOrigin);
            if (!crossOrigin.endsWith('px') || !Number.isFinite(offset)) {
                tail.style.removeProperty('left');
                return;
            }

            const maxLeft = Math.max(
                flyoutTailInset,
                popup.clientWidth - flyoutTailInset,
            );
            const left = Math.min(
                Math.max(offset - popup.clientLeft, flyoutTailInset),
                maxLeft,
            );
            tail.style.left = `${left.toString()}px`;
        };

        followSocket();
        const observer = new MutationObserver(followSocket);
        observer.observe(positioner, { attributeFilter: ['style'] });
        return () => observer.disconnect();
    }, []);

    return (
        <span
            aria-hidden="true"
            className={styles.flyoutTail}
            data-items-flyout-tail
            ref={tailRef}
        />
    );
}

const sheetSwipeDismissDistance = 72;

/**
 * The bottom sheet's grab handle. Dragging it down moves the sheet with
 * the finger; letting go far enough down closes it. "Zatvori", Escape and
 * a tap outside close it too.
 */
function ItemsSheetHandle({ onDismiss }: { onDismiss: () => void }) {
    const swipeRef = useRef<{
        distance: number;
        pointerId: number;
        startClientY: number;
    } | null>(null);

    const moveSheet = (handle: HTMLElement, distance: number) => {
        const sheet = handle.parentElement;
        if (!sheet) {
            return;
        }

        if (distance > 0) {
            sheet.style.translate = `0 ${distance.toString()}px`;
        } else {
            sheet.style.removeProperty('translate');
        }
    };

    const endSwipe = (
        event: ReactPointerEvent<HTMLDivElement>,
        allowDismiss: boolean,
    ) => {
        const swipe = swipeRef.current;
        if (!swipe || swipe.pointerId !== event.pointerId) {
            return;
        }

        swipeRef.current = null;
        releasePointerCapture(event.currentTarget, event.pointerId);
        if (allowDismiss && swipe.distance >= sheetSwipeDismissDistance) {
            onDismiss();
            return;
        }

        moveSheet(event.currentTarget, 0);
    };

    return (
        // Decorative for assistive tech: "Zatvori" and Escape close the sheet.
        <div
            aria-hidden="true"
            className={cx(styles.sheetHandle, 'shrink-0 pb-2.5 pt-2.5')}
            onPointerDown={(event) => {
                if (event.button !== 0 || swipeRef.current) {
                    return;
                }

                try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                    // Pointer capture is best-effort.
                }

                swipeRef.current = {
                    distance: 0,
                    pointerId: event.pointerId,
                    startClientY: event.clientY,
                };
            }}
            onPointerMove={(event) => {
                const swipe = swipeRef.current;
                if (!swipe || swipe.pointerId !== event.pointerId) {
                    return;
                }

                swipe.distance = Math.max(
                    0,
                    event.clientY - swipe.startClientY,
                );
                moveSheet(event.currentTarget, swipe.distance);
            }}
            onPointerUp={(event) => endSwipe(event, true)}
            onPointerCancel={(event) => endSwipe(event, false)}
        />
    );
}

/**
 * Where an open category shows its items: a flyout card above its socket on
 * wider screens, a bottom sheet above the dock on phones.
 */
type ItemsHudLayout = 'flyout' | 'sheet';

const itemsFlyoutQuery = '(min-width: 768px)';

function subscribeToItemsHudLayout(onChange: () => void) {
    const mediaQuery = window.matchMedia(itemsFlyoutQuery);
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
}

function itemsHudLayoutSnapshot(): ItemsHudLayout {
    return window.matchMedia(itemsFlyoutQuery).matches ? 'flyout' : 'sheet';
}

function serverItemsHudLayoutSnapshot(): ItemsHudLayout {
    return 'flyout';
}

function useItemsHudLayout() {
    return useSyncExternalStore(
        subscribeToItemsHudLayout,
        itemsHudLayoutSnapshot,
        serverItemsHudLayoutSnapshot,
    );
}

type ItemsHudAnchor = {
    getBoundingClientRect(): DOMRect;
};

type PickerItemProps = HudItemPicker & {
    beginPendingPlacement: ReturnType<typeof useBeginPendingHudPlacement>;
    tapPlacementSupported: boolean;
    layout: ItemsHudLayout;
    /** The dock, which the bottom sheet sits on. */
    sheetAnchorRef: RefObject<ItemsHudAnchor>;
};

const flyoutMaxColumns = 6;
// The medallion sizes its artwork to 80 %; a line icon reads better smaller.
const medallionIconStyle = { width: '55%', height: '55%' };

function PickerItem({
    beginPendingPlacement,
    tapPlacementSupported,
    label,
    shortLabel,
    items,
    imageSrc,
    layout,
    sheetAnchorRef,
}: PickerItemProps) {
    const [open, setOpen] = useState(false);
    // The open group, and for a season among the decorations the group in it.
    const [subPickerPath, setSubPickerPath] = useState<HudItemPicker[]>([]);
    const activeSubPicker = subPickerPath.at(-1) ?? null;
    const [hiddenForHudDrag, setHiddenForHudDrag] = useState(false);
    const [pickerCloseController, setPickerCloseController] = useState(
        () => new AbortController(),
    );
    const hudDragSessionIdRef = useRef<symbol | null>(null);
    const resetSubPickerAfterCloseRef = useRef(false);
    const hudDragRestoreTimeoutRef = useRef<number | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const backRef = useRef<HTMLButtonElement>(null);
    const groupFocus = useRef<{
        trigger: Element;
        previousPath: HudItemPicker[];
    } | null>(null);
    const currentLabel = activeSubPicker?.label ?? label;
    const currentImageSrc = activeSubPicker?.imageSrc ?? imageSrc;
    const currentItems = activeSubPicker?.items ?? items;
    const isSheet = layout === 'sheet';
    const subPickers = useMemo(
        () =>
            items.filter(
                (item): item is HudItemPicker => item.type === 'picker',
            ),
        [items],
    );
    // Groups become chips when they share the category with loose items, or
    // once one of them is open; a category of only groups shows them as
    // sockets until one is picked.
    const showChips =
        subPickers.length > 0 &&
        (activeSubPicker !== null ||
            items.some((item) => item.type === 'entity'));
    const gridItems = currentItems.filter(
        (item) =>
            item.type === 'entity' ||
            (item.type === 'picker' && !(showChips && !activeSubPicker)),
    );
    const flyoutColumns = Math.min(
        flyoutMaxColumns,
        Math.max(1, gridItems.length),
    );
    const currentImagePreloads = useMemo(
        () => getHudImagePreloads(items),
        [items],
    );
    const nextLevelImagePreloads = useMemo(
        () => getNextLevelHudImagePreloads(currentItems),
        [currentItems],
    );
    const preloadCurrentImages = useCallback(
        () => preloadHudImages(currentImagePreloads),
        [currentImagePreloads],
    );

    const clearHudDragRestoreTimeout = useCallback(() => {
        if (hudDragRestoreTimeoutRef.current === null) {
            return;
        }

        window.clearTimeout(hudDragRestoreTimeoutRef.current);
        hudDragRestoreTimeoutRef.current = null;
    }, []);

    const resetClosedSubPicker = useCallback(() => {
        resetSubPickerAfterCloseRef.current = false;
        setSubPickerPath([]);
    }, []);

    // The leaving card keeps its group; the next opening starts at the top.
    const scheduleClosedSubPickerReset = useCallback(() => {
        resetSubPickerAfterCloseRef.current = true;
    }, []);

    const restorePickerAfterHudDrag = useCallback(() => {
        hudDragRestoreTimeoutRef.current = null;
        setHiddenForHudDrag(false);
    }, []);

    const handleHudDragStart = useCallback(
        (sessionId: symbol) => {
            hudDragSessionIdRef.current = sessionId;
            clearHudDragRestoreTimeout();
            resetSubPickerAfterCloseRef.current = false;
            setHiddenForHudDrag(true);
        },
        [clearHudDragRestoreTimeout],
    );

    const handleHudDragEnd = useCallback(
        (sessionId: symbol) => {
            if (hudDragSessionIdRef.current !== sessionId) {
                return;
            }

            hudDragSessionIdRef.current = null;
            clearHudDragRestoreTimeout();
            hudDragRestoreTimeoutRef.current = window.setTimeout(
                restorePickerAfterHudDrag,
                0,
            );
        },
        [clearHudDragRestoreTimeout, restorePickerAfterHudDrag],
    );

    const handleOpenChange = useCallback(
        (nextOpen: boolean) => {
            if (nextOpen) {
                if (pickerCloseController.signal.aborted) {
                    setPickerCloseController(new AbortController());
                }
                if (resetSubPickerAfterCloseRef.current) {
                    resetClosedSubPicker();
                }
                setOpen(true);
                return;
            }

            hudDragSessionIdRef.current = null;
            // The sockets stay mounted throughout the exit animation.
            pickerCloseController.abort();
            clearHudDragRestoreTimeout();
            setOpen(false);
            setHiddenForHudDrag(false);
            scheduleClosedSubPickerReset();
        },
        [
            clearHudDragRestoreTimeout,
            pickerCloseController,
            resetClosedSubPicker,
            scheduleClosedSubPickerReset,
        ],
    );

    const closePicker = useCallback(
        () => handleOpenChange(false),
        [handleOpenChange],
    );

    // On a phone a tapped item waits in the garden for "Postavi": the sheet
    // closes but keeps its group, and Odustani brings it back as it was.
    const handleTapPlacement = useCallback(
        (start: HudTapPlacementStart) => {
            const started = beginPendingPlacement({
                ...start,
                onCancel: () => {
                    resetSubPickerAfterCloseRef.current = false;
                    handleOpenChange(true);
                },
            });
            if (!started) {
                return;
            }
            handleOpenChange(false);
            // Opening the category again later starts from its top level.
            resetSubPickerAfterCloseRef.current = true;
        },
        [beginPendingPlacement, handleOpenChange],
    );

    // A keyboard press can remove its own socket, chip or Back button.
    // Hand focus on before Base UI restores it to the whole pop-up. Keep
    // focus on controls that survived, including the filter chips.
    useLayoutEffect(() => {
        const request = groupFocus.current;
        groupFocus.current = null;
        if (
            !request ||
            request.trigger.isConnected ||
            !open ||
            document.activeElement !== document.body
        ) {
            return;
        }
        const grid = scrollRef.current;
        const returnTo = request.previousPath[subPickerPath.length]?.label;
        const group = returnTo
            ? grid?.querySelector<HTMLButtonElement>(
                  `button[aria-label="${CSS.escape(returnTo)}"]`,
              )
            : null;
        const target =
            group ?? grid?.querySelector('button') ?? backRef.current;
        target?.focus();
    }, [subPickerPath, open]);

    const showSubPicker = (path: HudItemPicker[]) => {
        const trigger = document.activeElement;
        if (trigger?.matches(':focus-visible')) {
            groupFocus.current = { trigger, previousPath: subPickerPath };
        }
        scrollRef.current?.scrollTo({ top: 0 });
        setSubPickerPath(path);
    };

    // On a phone the sheet steps aside once an item is bought with a tap,
    // so the player sees it land in the garden.
    const handlePlacementRequested = isSheet ? closePicker : undefined;

    useEffect(
        () => () => {
            clearHudDragRestoreTimeout();
        },
        [clearHudDragRestoreTimeout],
    );

    useEffect(() => {
        if (!open) {
            return;
        }

        return scheduleHudImagePreload(nextLevelImagePreloads);
    }, [nextLevelImagePreloads, open]);

    return (
        <Popper
            open={open}
            side="top"
            align="center"
            sideOffset={isSheet ? 8 : 30}
            collisionPadding={8}
            virtualRef={isSheet ? sheetAnchorRef : undefined}
            className={cx(
                gameCardClassName,
                'relative flex flex-col',
                isSheet
                    ? 'h-[min(35rem,65dvh,var(--available-height))] w-(--anchor-width) max-w-none px-4 pb-3'
                    : cx(
                          'max-h-[min(34rem,var(--available-height))] w-fit max-w-[calc(100vw-1rem)] origin-(--transform-origin) p-3',
                          showChips && 'min-w-[min(31.5rem,calc(100vw-1rem))]',
                      ),
                hiddenForHudDrag && 'hidden',
            )}
            onOpenChange={handleOpenChange}
            data-active-items-picker={currentLabel}
            data-items-hud-surface="true"
            data-items-picker-content="true"
            data-items-picker-drag-hidden={hiddenForHudDrag ? 'true' : 'false'}
            data-items-picker-layout={layout}
            trigger={
                <button
                    type="button"
                    aria-label={label}
                    className={cx(
                        styles.slot,
                        'flex w-[60px] shrink-0 flex-col items-center md:w-[84px]',
                    )}
                    data-open={open ? 'true' : 'false'}
                    onFocus={preloadCurrentImages}
                    onPointerEnter={preloadCurrentImages}
                    onTouchStart={preloadCurrentImages}
                >
                    <span
                        className={cx(
                            styles.slotBody,
                            'flex flex-col items-center gap-[3px] md:gap-1',
                        )}
                    >
                        <span
                            className={cx(
                                gameSocketClassName,
                                styles.slotSocket,
                                'h-[52px] w-14 md:h-[62px] md:w-[66px]',
                            )}
                            data-active={open ? 'true' : undefined}
                        >
                            <span
                                aria-hidden="true"
                                className={cx(styles.slotTab, 'hidden md:grid')}
                            >
                                {open ? (
                                    <Down
                                        className="size-3"
                                        strokeWidth={3.4}
                                    />
                                ) : (
                                    <Up className="size-3" strokeWidth={3.4} />
                                )}
                            </span>
                            <Image
                                src={imageSrc}
                                alt={label}
                                className="size-10 md:size-[50px]"
                                draggable={false}
                                width={pickerThumbnailSize}
                                height={pickerThumbnailSize}
                            />
                        </span>
                        <span
                            className={cx(
                                styles.slotLabel,
                                'whitespace-nowrap text-[11px] leading-[14px] md:text-xs md:leading-4',
                            )}
                        >
                            {shortLabel ?? label}
                        </span>
                    </span>
                </button>
            }
        >
            {isSheet ? <ItemsSheetHandle onDismiss={closePicker} /> : null}
            <div
                className={cx(
                    'flex shrink-0 items-center gap-2.5',
                    isSheet ? 'mb-3' : 'mb-2.5',
                )}
            >
                {activeSubPicker && (
                    <GameMedallionButton
                        icon={
                            <Left style={medallionIconStyle} strokeWidth={3} />
                        }
                        ref={backRef}
                        label="Natrag"
                        size="sm"
                        className={gamePopClassName}
                        onClick={() =>
                            showSubPicker(subPickerPath.slice(0, -1))
                        }
                    />
                )}
                <GameMedallion
                    key={`art:${currentLabel}`}
                    className={gamePopClassName}
                    tone="grass"
                    size="sm"
                >
                    <Image
                        src={currentImageSrc}
                        alt=""
                        draggable={false}
                        width={pickerThumbnailSize}
                        height={pickerThumbnailSize}
                    />
                </GameMedallion>
                <span
                    key={`label:${currentLabel}`}
                    className={cx(
                        styles.pickerLabel,
                        'min-w-0 flex-1 truncate font-extrabold',
                        isSheet
                            ? 'text-[17px] leading-6'
                            : 'text-[15px] leading-5',
                    )}
                >
                    {currentLabel}
                </span>
                {isSheet ? (
                    <GameMedallionButton
                        icon={
                            <Close style={medallionIconStyle} strokeWidth={3} />
                        }
                        label="Zatvori"
                        size="md"
                        onClick={closePicker}
                    />
                ) : null}
            </div>
            {showChips ? (
                <div
                    className={cx(
                        'flex shrink-0 gap-1.5',
                        isSheet
                            ? cx(
                                  styles.sheetChips,
                                  'mb-3.5 overflow-x-auto overscroll-x-contain pb-1',
                              )
                            : // Wraps inside the width the grid sets, never widening the flyout.
                              'mb-3 w-0 min-w-full flex-wrap',
                    )}
                >
                    {subPickers.map((picker) => (
                        <SubPickerChip
                            key={`chip:${picker.label}`}
                            picker={picker}
                            pressed={subPickerPath[0]?.label === picker.label}
                            onToggle={() =>
                                showSubPicker(
                                    subPickerPath[0]?.label === picker.label
                                        ? []
                                        : [picker],
                                )
                            }
                        />
                    ))}
                </div>
            ) : null}
            <div
                key={`items:${currentLabel}`}
                ref={scrollRef}
                data-items-picker-scroll
                className={cx(
                    // Keep raised price chips below the details popover.
                    'isolate grid min-h-0 flex-1 content-start justify-items-center overflow-y-auto overflow-x-hidden overscroll-contain',
                    isSheet
                        ? // Rows leave room for the price chips hanging off the sockets.
                          'grid-cols-4 gap-y-2.5 px-1 pb-2 pt-1.5'
                        : // A classic scrollbar must not eat into the fixed columns.
                          'gap-x-2 gap-y-2.5 px-1.5 pb-1.5 pt-1.5 [scrollbar-gutter:stable]',
                )}
                style={
                    isSheet
                        ? undefined
                        : {
                              gridTemplateColumns: `repeat(${flyoutColumns.toString()}, 4.5rem)`,
                          }
                }
            >
                {activeSubPicker?.autumnCollectionId && (
                    <AutumnArrangementPreview
                        collectionId={activeSubPicker.autumnCollectionId}
                    />
                )}
                {gridItems.map((item) => {
                    if (item.type === 'entity') {
                        return (
                            <EntityItem
                                key={`entity:${item.name}`}
                                {...item}
                                onHudDragEnd={handleHudDragEnd}
                                onHudDragStart={handleHudDragStart}
                                onPlacementRequested={handlePlacementRequested}
                                onTapPlacement={
                                    isSheet && tapPlacementSupported
                                        ? handleTapPlacement
                                        : undefined
                                }
                                pickerCloseSignal={pickerCloseController.signal}
                                pickerLayout={layout}
                                pickerScrollRef={scrollRef}
                            />
                        );
                    }

                    if (item.type === 'picker') {
                        return (
                            <SubPickerSocket
                                key={`picker:${item.label}`}
                                picker={item}
                                onOpen={() =>
                                    showSubPicker([...subPickerPath, item])
                                }
                            />
                        );
                    }

                    return null;
                })}
            </div>
            {isSheet ? null : <ItemsFlyoutTail />}
        </Popper>
    );
}

export function ItemsHud({
    preloadOnIdle = true,
}: {
    preloadOnIdle?: boolean;
} = {}) {
    const { data: blockData } = useBlockData();
    const {
        query: { data: garden },
        localSandboxStorageKey,
    } = useCurrentGardenQuery();
    const beginPendingPlacement = useBeginPendingHudPlacement({
        blockData,
        garden,
        localSandboxStorageKey,
    });
    const tapPlacementSupported = usePendingHudPlacementSupported();
    const isSandbox = Boolean(garden?.isSandbox);
    const layout = useItemsHudLayout();
    const trayRef = useRef<HTMLDivElement>(null);
    const sheetAnchorRef = useRef<ItemsHudAnchor>({
        getBoundingClientRect: () =>
            trayRef.current?.getBoundingClientRect() ?? new DOMRect(),
    });
    const pickupBlock = useGameState((state) => state.pickupBlock);
    const dropTargetActive = useGameState(
        (state) => state.itemsHudDropTargetActive,
    );
    const winterTray = useGameState((state) =>
        isWinterTrayMonth(state.freezeTime ?? new Date()),
    );
    const hudItems = useMemo(
        () => getHudItems({ blockData, isSandbox, winterTray }),
        [blockData, isSandbox, winterTray],
    );
    const initialImagePreloads = useMemo(
        () => getNextLevelHudImagePreloads(hudItems),
        [hudItems],
    );
    // While a tapped item waits for "Postavi", its bars stand in for the dock.
    // The dock stays mounted, so Odustani can bring back the open category.
    const pendingPlacementActive = usePendingHudPlacementActive();
    const dropTargetVisible = Boolean(pickupBlock);
    const dropBadge = useGamePresence(dropTargetVisible);
    const dropTargetLabel = isSandbox ? 'Obriši' : 'Recikliranje';
    // Sandbox gardens delete with no refund: the red bin, not the crate.
    const dropTargetArt = isSandbox ? 'delete' : 'recycle';
    const dropTargetTone = getBlockOptionsArtTone(dropTargetArt);

    useEffect(
        () =>
            preloadOnIdle
                ? scheduleHudImagePreload(initialImagePreloads)
                : undefined,
        [initialImagePreloads, preloadOnIdle],
    );

    return (
        <>
            <PendingPlacementHud />
            <div
                ref={trayRef}
                aria-hidden={pendingPlacementActive ? true : undefined}
                inert={pendingPlacementActive ? true : undefined}
                data-items-hud
                data-items-hud-surface="true"
                {...(dropTargetVisible
                    ? {
                          [itemsHudDropTargetAttribute]: 'true',
                          [itemsHudDropTargetActiveAttribute]: dropTargetActive
                              ? 'true'
                              : 'false',
                          'data-tone': dropTargetTone,
                      }
                    : {})}
                className={cx(
                    gameCardClassName,
                    // A dock along the bottom edge on phones, a centred tray above.
                    // The dock stops at the widest phone's width, so on small
                    // tablets its slots keep a phone's spacing instead of
                    // spreading out.
                    'pointer-events-auto relative mx-3 mb-3 min-w-0 max-w-[26rem] flex-1 px-2.5 pb-2 pt-0.5 md:mx-auto md:mb-4 md:w-fit md:max-w-[calc(100vw-1rem)] md:flex-none md:px-3 xl:mb-5',
                    dropTargetVisible &&
                        blockOptionsDropZoneClassName(dropTargetActive),
                    pendingPlacementActive && 'hidden',
                )}
            >
                {dropBadge.present && (
                    <div
                        aria-hidden="true"
                        className={cx(
                            'pointer-events-none absolute inset-0 z-10 grid place-items-center px-3',
                            dropBadge.exiting && gamePopOutClassName,
                        )}
                    >
                        <div
                            className={blockOptionsDropBadgeClassName}
                            data-active={dropTargetActive ? 'true' : 'false'}
                            data-tone={dropTargetTone}
                        >
                            <BlockOptionsMedallion
                                art={dropTargetArt}
                                pop
                                size="sm"
                            />
                            <span>{dropTargetLabel}</span>
                        </div>
                    </div>
                )}
                <div
                    className={cx(
                        // The whole slot is the target on a phone; narrow phones scroll the row.
                        'flex items-end justify-between gap-1 overflow-x-auto overflow-y-hidden px-0.5 pt-2.5 md:justify-center md:gap-1.5 md:overflow-visible md:px-0 md:pt-3',
                        dropTargetVisible && 'opacity-35',
                    )}
                >
                    {hudItems.map((item, index) => {
                        if (item.type === 'separator') {
                            return (
                                <span
                                    aria-hidden="true"
                                    className="mx-0.5 mb-3.5 h-11 shrink-0 self-center border-l-2 border-dashed border-tertiary md:mx-1 md:mb-3 md:h-14"
                                    // biome-ignore lint/suspicious/noArrayIndexKey: Allowed
                                    key={index}
                                />
                            );
                        }

                        if (item.type === 'entity') {
                            return <EntityItem key={item.name} {...item} />;
                        }

                        if (item.type === 'picker') {
                            return (
                                <PickerItem
                                    beginPendingPlacement={
                                        beginPendingPlacement
                                    }
                                    tapPlacementSupported={
                                        tapPlacementSupported
                                    }
                                    key={item.label}
                                    {...item}
                                    layout={layout}
                                    sheetAnchorRef={sheetAnchorRef}
                                />
                            );
                        }

                        return null;
                    })}
                </div>
            </div>
        </>
    );
}
