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
import { woodlandArrangementNames } from '@gredice/js/woodlandArrangements';
import { woodlandMushrooms } from '@gredice/js/woodlandMushrooms';
import { BlockImage, getBlockImageUrl } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { Divider } from '@gredice/ui/Divider';
import { IconButton } from '@gredice/ui/IconButton';
import { Info, Left, Navigate, Up } from '@gredice/ui/icons';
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
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    BlockOptionsMedallion,
    blockOptionsDropBadgeClassName,
    blockOptionsDropZoneClassName,
} from '../blockOptions/BlockOptionsArt';
import { getBlockOptionsArtTone } from '../blockOptions/blockOptionsArtwork';
import { isUserPlaceableEntityName } from '../entities/ladybugs/environmentAnimalPolicy';
import { arrowSignNames } from '../entities/signageConfig';
import { useBlockData } from '../hooks/useBlockData';
import { useBlockPlace } from '../hooks/useBlockPlace';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useIsSandboxGarden } from '../hooks/useCurrentGarden';
import { isInternalSceneBlockData } from '../internalSceneBlockData';
import {
    itemsHudDropTargetActiveAttribute,
    itemsHudDropTargetAttribute,
} from '../itemsHudDropTarget';
import { KnownPages } from '../knownPages';
import { useGameState } from '../useGameState';
import { AutumnArrangementPreview } from './AutumnArrangementPreview';
import { getAutumnItemCollections } from './autumnItemCollections';
import { HudCard } from './components/HudCard';
import {
    type HudImagePreload,
    preloadHudImages,
    scheduleHudImagePreload,
} from './hudImagePreload';
import {
    getHudEntityPlacementAvailability,
    type HudEntityPlacementAvailability,
} from './itemPlacementAvailability';

type HudItemEntity = {
    type: 'entity';
    name: string;
    footprintLabel?: string;
};

type HudItemPicker = {
    autumnCollectionId?: string;
    type: 'picker';
    label: string;
    imageSrc: string;
    items: HudItem[];
};

type HudItem = HudItemEntity | HudItemPicker | { type: 'separator' };

const pickerThumbnailSize = 40;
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
const mouseHudDragStartDistance = 6;
const touchHudDragStartDistance = 12;

function hudDragStartDistance(pointerType: string) {
    return pointerType === 'touch'
        ? touchHudDragStartDistance
        : mouseHudDragStartDistance;
}

type HudEntityPlacementState = {
    availability: HudEntityPlacementAvailability;
    block: BlockData;
};

function useHudEntityPlacementState(
    name: string,
): HudEntityPlacementState | null {
    const { data: blockData } = useBlockData();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const { data: account, isLoading: isAccountLoading } = useCurrentAccount();
    const isSandbox = useIsSandboxGarden();
    const block = blockData?.find((block) => block.information.name === name);
    // Scene-only fallbacks keep authored public/outlet scenes renderable before
    // their catalog row is deployed, but they must never become a shop item.
    if (!block || isInternalSceneBlockData(block)) {
        return null;
    }

    return {
        availability: getHudEntityPlacementAvailability({
            accountSunflowers: account?.sunflowers.amount,
            block,
            isAccountLoading,
            isSandbox,
            timeOfDay,
        }),
        block,
    };
}

type HudDragSession = {
    activated: boolean;
    element: HTMLElement;
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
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
    variant,
}: {
    blockName: string;
    enabled: boolean;
    onHudDragEnd?: () => void;
    onHudDragStart?: () => void;
    variant?: number;
}) {
    const sessionRef = useRef<HudDragSession | null>(null);
    const listenerCleanupRef = useRef<(() => void) | null>(null);
    const suppressNextClick = useRef(false);
    const beginHudPlacementDrag = useGameState(
        (state) => state.beginHudPlacementDrag,
    );
    const updateHudPlacementDragPointer = useGameState(
        (state) => state.updateHudPlacementDragPointer,
    );
    const requestHudPlacementDrop = useGameState(
        (state) => state.requestHudPlacementDrop,
    );
    const clearHudPlacementDrag = useGameState(
        (state) => state.clearHudPlacementDrag,
    );

    const cleanupSession = useCallback(() => {
        const session = sessionRef.current;
        if (session) {
            releasePointerCapture(session.element, session.pointerId);
        }

        listenerCleanupRef.current?.();
        listenerCleanupRef.current = null;
        sessionRef.current = null;
    }, []);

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
                if (distance <= hudDragStartDistance(session.pointerType)) {
                    return;
                }

                session.activated = true;
                suppressNextClick.current = true;
                onHudDragStart?.();
                beginHudPlacementDrag({
                    blockName,
                    pointerType: session.pointerType,
                    variant,
                    ...pointer,
                });
            } else {
                updateHudPlacementDragPointer(pointer);
            }

            event.preventDefault();
        },
        [
            beginHudPlacementDrag,
            blockName,
            onHudDragStart,
            updateHudPlacementDragPointer,
            variant,
        ],
    );

    const handlePointerUp = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            if (session.activated) {
                event.preventDefault();
                requestHudPlacementDrop({
                    clientX: event.clientX,
                    clientY: event.clientY,
                    pointerId: event.pointerId,
                });
                onHudDragEnd?.();
            }

            cleanupSession();
        },
        [cleanupSession, onHudDragEnd, requestHudPlacementDrop],
    );

    const handlePointerCancel = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            if (session.activated) {
                clearHudPlacementDrag();
                onHudDragEnd?.();
            }

            cleanupSession();
        },
        [cleanupSession, clearHudPlacementDrag, onHudDragEnd],
    );

    const addSessionListeners = useCallback(() => {
        listenerCleanupRef.current?.();

        const handleWindowPointerMove = (event: PointerEvent) =>
            handlePointerMove(event);
        const handleWindowPointerUp = (event: PointerEvent) =>
            handlePointerUp(event);
        const handleWindowPointerCancel = (event: PointerEvent) =>
            handlePointerCancel(event);

        window.addEventListener('pointermove', handleWindowPointerMove, {
            passive: false,
        });
        window.addEventListener('pointerup', handleWindowPointerUp);
        window.addEventListener('pointercancel', handleWindowPointerCancel);

        listenerCleanupRef.current = () => {
            window.removeEventListener('pointermove', handleWindowPointerMove);
            window.removeEventListener('pointerup', handleWindowPointerUp);
            window.removeEventListener(
                'pointercancel',
                handleWindowPointerCancel,
            );
        };
    }, [handlePointerCancel, handlePointerMove, handlePointerUp]);

    useEffect(() => cleanupSession, [cleanupSession]);

    const handlePointerDown = useCallback(
        (event: ReactPointerEvent<HTMLElement>) => {
            if (
                !enabled ||
                event.button !== 0 ||
                event.isPrimary === false ||
                sessionRef.current
            ) {
                return;
            }

            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // Pointer capture is best-effort for browser-driven drags.
            }

            sessionRef.current = {
                activated: false,
                element: event.currentTarget,
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                startClientX: event.clientX,
                startClientY: event.clientY,
            };
            addSessionListeners();
        },
        [addSessionListeners, enabled],
    );

    const handleClick = useCallback((event: ReactMouseEvent<HTMLElement>) => {
        if (!suppressNextClick.current) {
            return;
        }

        suppressNextClick.current = false;
        event.preventDefault();
        event.stopPropagation();
    }, []);

    const handleNativeDragStart = useCallback(
        (event: ReactDragEvent<HTMLElement>) => {
            event.preventDefault();
        },
        [],
    );

    return {
        className: enabled
            ? 'cursor-grab touch-none select-none active:cursor-grabbing'
            : '',
        onClick: handleClick,
        onDragStart: handleNativeDragStart,
        onPointerDown: handlePointerDown,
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

function getHudItems({
    blockData,
    isSandbox,
}: {
    blockData: BlockData[] | null | undefined;
    isSandbox: boolean;
}) {
    const autumnCollections = getAutumnItemCollections({
        blockData,
        isSandbox,
    });
    const autumnPickers: HudItemPicker[] = autumnCollections.map(
        (collection) => ({
            type: 'picker',
            label: collection.label,
            autumnCollectionId: collection.id,
            imageSrc: getBlockImageUrl(collection.entityNames[0]),
            items: collection.entityNames.map((name) => {
                const block = blockData?.find(
                    (block) => block.information.name === name,
                );
                const width = block?.attributes.spanWidth ?? 1;
                const depth = block?.attributes.spanDepth ?? 1;
                return {
                    type: 'entity',
                    name,
                    ...(width > 1 || depth > 1
                        ? { footprintLabel: `${width} × ${depth}` }
                        : {}),
                };
            }),
        }),
    );
    const seasonalItems = items.flatMap<HudItem>((item) =>
        item.type === 'picker' &&
        item.label === 'Dekoracija' &&
        autumnPickers.length > 0
            ? [
                  item,
                  {
                      type: 'picker',
                      label: 'Jesen',
                      imageSrc: autumnPickers[0].imageSrc,
                      items: autumnPickers,
                  },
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
                items: [...item.items, ...sandboxExtraItemsByPicker.Blokovi],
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

function PlaceEntityButton({
    name,
    onPlaced,
    onSelectionRequired,
    simple,
    variant,
}: {
    name: string;
    onPlaced?: () => void;
    onSelectionRequired?: () => void;
    simple?: boolean;
    variant?: number;
}) {
    const placeBlock = useBlockPlace();
    const entityPlacement = useHudEntityPlacementState(name);
    const isSandbox = useIsSandboxGarden();
    const requiresVariantSelection =
        name === horseAppearanceVariants.entityName;

    if (!entityPlacement) return null;

    const {
        availabilityMessage,
        hasEnoughSunflowers,
        hasSunflowerPrice,
        insufficientSunflowersMessage,
        isAvailableNow,
        isPlaceable,
        sunflowerPrice,
        canPlace,
    } = entityPlacement.availability;

    function placeEntity() {
        if (!canPlace) {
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
    }

    if (!isPlaceable && simple) return null;

    return (
        <Stack spacing={1}>
            <Button
                className={cx(
                    !simple && 'justify-between',
                    simple && 'py-0 h-8',
                )}
                onClick={placeEntity}
                size={simple ? 'sm' : 'md'}
                variant="soft"
                disabled={
                    !isPlaceable ||
                    !isAvailableNow ||
                    !hasEnoughSunflowers ||
                    (requiresVariantSelection &&
                        !simple &&
                        variant === undefined)
                }
                endDecorator={
                    <Row
                        className={cx(
                            !simple &&
                                'rounded-full p-1 gap border border-primary/15 bg-primary/15 text-primary w-fit pr-2',
                            !isSandbox && !sunflowerPrice && 'pl-2',
                        )}
                    >
                        <SunflowerText>
                            {isSandbox
                                ? '🌻 0'
                                : hasSunflowerPrice && isAvailableNow
                                  ? `🌻 ${sunflowerPrice}`
                                  : availabilityMessage
                                    ? 'Noću'
                                    : 'Nedostupno'}
                        </SunflowerText>
                    </Row>
                }
            >
                {!simple && <span className="self-center">Postavi</span>}
                {simple && requiresVariantSelection && variant === undefined ? (
                    <span className="sr-only">Odaberi dlaku</span>
                ) : null}
            </Button>
            {requiresVariantSelection && !simple && variant === undefined ? (
                <Typography level="body3" className="text-muted-foreground">
                    Odaberi boju dlake prije postavljanja.
                </Typography>
            ) : null}
            {availabilityMessage && !simple && (
                <Typography level="body3" className="text-muted-foreground">
                    {availabilityMessage}
                </Typography>
            )}
            {insufficientSunflowersMessage && !simple && (
                <Typography level="body3" className="text-muted-foreground">
                    {insufficientSunflowersMessage}
                </Typography>
            )}
        </Stack>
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

type EntityItemProps = HudItemEntity & {
    onHudDragEnd?: () => void;
    onHudDragStart?: () => void;
};

export function EntityItem({
    footprintLabel,
    name,
    onHudDragEnd,
    onHudDragStart,
}: EntityItemProps) {
    const [open, setOpen] = useState(false);
    const [horseVariant, setHorseVariant] =
        useState<HorseAppearanceVariant | null>(null);
    const isHorse = name === horseAppearanceVariants.entityName;
    const entityPlacement = useHudEntityPlacementState(name);
    const dragPlacement = useHudEntityDragPlacement({
        blockName: name,
        enabled:
            (entityPlacement?.availability.canPlace ?? false) &&
            (!isHorse || horseVariant !== null),
        onHudDragEnd,
        onHudDragStart,
        variant: horseVariant ?? undefined,
    });

    if (!entityPlacement) return null;

    const { block } = entityPlacement;
    const displayLabel = footprintLabel
        ? `${block.information.label} ${footprintLabel}`
        : block.information.label;

    return (
        <Stack spacing={2}>
            <Popper
                open={open}
                sideOffset={12}
                onOpenChange={(open) => setOpen(open)}
                data-items-hud-surface="true"
                className={cx(
                    'border-tertiary border-b-4 p-2',
                    isHorse
                        ? 'w-[calc(100vw-1rem)] max-w-md'
                        : 'w-fit max-w-xs md:w-80',
                )}
                trigger={
                    <IconButton
                        aria-label={displayLabel}
                        size="lg"
                        className={cx('size-16', dragPlacement.className)}
                        variant="plain"
                        data-items-hud-entity={name}
                        onClick={dragPlacement.onClick}
                        onDragStart={dragPlacement.onDragStart}
                        onPointerDown={dragPlacement.onPointerDown}
                    >
                        <BlockImage
                            blockName={name}
                            alt={displayLabel}
                            draggable={false}
                            width={64}
                            height={64}
                        />
                    </IconButton>
                }
            >
                <Stack>
                    <Row spacing={isHorse ? 2 : 4} alignItems="start">
                        <BlockImage
                            blockName={name}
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
                                name={name}
                                variant={horseVariant ?? undefined}
                                onPlaced={() => {
                                    if (isHorse) {
                                        setHorseVariant(null);
                                        setOpen(false);
                                    }
                                }}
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
                                    startDecorator={<Info className="size-4" />}
                                >
                                    Više informacija
                                </Button>
                            </Link>
                        </Stack>
                    </Row>
                </Stack>
            </Popper>
            <PlaceEntityButton
                name={name}
                simple
                variant={horseVariant ?? undefined}
                onPlaced={() => {
                    if (isHorse) {
                        setHorseVariant(null);
                        setOpen(false);
                    }
                }}
                onSelectionRequired={() => setOpen(true)}
            />
        </Stack>
    );
}

function SubPickerButton({
    picker,
    onOpen,
}: {
    picker: HudItemPicker;
    onOpen: () => void;
}) {
    const imagePreloads = useMemo(
        () => getHudImagePreloads(picker.items),
        [picker.items],
    );
    const preloadPickerImages = useCallback(
        () => preloadHudImages(imagePreloads),
        [imagePreloads],
    );

    return (
        <Stack spacing={2} alignItems="center">
            <IconButton
                aria-label={picker.label}
                size="lg"
                className="size-16"
                variant="plain"
                onClick={onOpen}
                onFocus={preloadPickerImages}
                onPointerEnter={preloadPickerImages}
                onTouchStart={preloadPickerImages}
            >
                <Image
                    src={picker.imageSrc}
                    alt={picker.label}
                    className="absolute size-10 -mb-4"
                    draggable={false}
                    width={40}
                    height={40}
                />
                <Navigate className="absolute top-0.5 right-0.5 text-muted-foreground size-4" />
            </IconButton>
            <span
                aria-hidden="true"
                data-items-picker-group-label
                className="flex h-8 max-w-20 items-center justify-center px-1 text-center text-xs font-medium leading-tight text-muted-foreground"
            >
                {picker.label}
            </span>
        </Stack>
    );
}

function PickerItem({ label, items, imageSrc }: HudItemPicker) {
    const [open, setOpen] = useState(false);
    const [activeSubPicker, setActiveSubPicker] =
        useState<HudItemPicker | null>(null);
    const [hiddenForHudDrag, setHiddenForHudDrag] = useState(false);
    const resetSubPickerAfterCloseRef = useRef(false);
    const hudDragRestoreTimeoutRef = useRef<number | null>(null);
    const subPickerResetTimeoutRef = useRef<number | null>(null);
    const currentLabel = activeSubPicker?.label ?? label;
    const currentItems = activeSubPicker?.items ?? items;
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

    const clearSubPickerResetTimeout = useCallback(() => {
        if (subPickerResetTimeoutRef.current === null) {
            return;
        }

        window.clearTimeout(subPickerResetTimeoutRef.current);
        subPickerResetTimeoutRef.current = null;
    }, []);

    const resetClosedSubPicker = useCallback(() => {
        resetSubPickerAfterCloseRef.current = false;
        setActiveSubPicker(null);
    }, []);

    const scheduleClosedSubPickerReset = useCallback(() => {
        clearSubPickerResetTimeout();
        resetSubPickerAfterCloseRef.current = true;
        subPickerResetTimeoutRef.current = window.setTimeout(
            resetClosedSubPicker,
            180,
        );
    }, [clearSubPickerResetTimeout, resetClosedSubPicker]);

    const restorePickerAfterHudDrag = useCallback(() => {
        hudDragRestoreTimeoutRef.current = null;
        clearSubPickerResetTimeout();
        resetSubPickerAfterCloseRef.current = false;
        setHiddenForHudDrag(false);
        setOpen(true);
    }, [clearSubPickerResetTimeout]);

    const handleHudDragStart = useCallback(() => {
        clearHudDragRestoreTimeout();
        clearSubPickerResetTimeout();
        resetSubPickerAfterCloseRef.current = false;
        setHiddenForHudDrag(true);
    }, [clearHudDragRestoreTimeout, clearSubPickerResetTimeout]);

    const handleHudDragEnd = useCallback(() => {
        clearHudDragRestoreTimeout();
        hudDragRestoreTimeoutRef.current = window.setTimeout(
            restorePickerAfterHudDrag,
            0,
        );
    }, [clearHudDragRestoreTimeout, restorePickerAfterHudDrag]);

    const handleOpenChange = useCallback(
        (nextOpen: boolean) => {
            if (nextOpen) {
                clearSubPickerResetTimeout();
                if (resetSubPickerAfterCloseRef.current) {
                    resetClosedSubPicker();
                }
                setOpen(true);
                return;
            }

            setOpen(false);
            setHiddenForHudDrag(false);
            scheduleClosedSubPickerReset();
        },
        [
            clearSubPickerResetTimeout,
            resetClosedSubPicker,
            scheduleClosedSubPickerReset,
        ],
    );

    useEffect(
        () => () => {
            clearHudDragRestoreTimeout();
            clearSubPickerResetTimeout();
        },
        [clearHudDragRestoreTimeout, clearSubPickerResetTimeout],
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
            className={cx(
                'w-fit overflow-hidden border-tertiary border-b-4 flex flex-col max-h-(--available-height)',
                hiddenForHudDrag && 'hidden',
            )}
            sideOffset={12}
            onOpenChange={handleOpenChange}
            data-active-items-picker={currentLabel}
            data-items-hud-surface="true"
            data-items-picker-content="true"
            data-items-picker-drag-hidden={hiddenForHudDrag ? 'true' : 'false'}
            trigger={
                <IconButton
                    aria-label={label}
                    size="lg"
                    className="size-16"
                    variant="plain"
                    onFocus={preloadCurrentImages}
                    onPointerEnter={preloadCurrentImages}
                    onTouchStart={preloadCurrentImages}
                >
                    <Image
                        src={imageSrc}
                        alt={label}
                        className="absolute size-10 -mb-4"
                        draggable={false}
                        width={40}
                        height={40}
                    />
                    <Up className="absolute top-0.5 text-muted-foreground" />
                </IconButton>
            }
        >
            <Row
                spacing={1}
                alignItems="center"
                className="bg-muted p-2 border-b shrink-0"
            >
                {activeSubPicker && (
                    <IconButton
                        aria-label="Natrag"
                        size="sm"
                        variant="plain"
                        onClick={() => setActiveSubPicker(null)}
                    >
                        <Left className="size-4" />
                    </IconButton>
                )}
                <Typography semiBold level="body2">
                    {currentLabel}
                </Typography>
            </Row>
            <div
                data-items-picker-scroll
                className="grid gap-1 p-2 grid-cols-4 md:grid-cols-6 overflow-y-auto overscroll-contain"
            >
                {activeSubPicker?.autumnCollectionId && (
                    <AutumnArrangementPreview
                        collectionId={activeSubPicker.autumnCollectionId}
                    />
                )}
                {currentItems.map((item) => {
                    if (item.type === 'entity') {
                        return (
                            <EntityItem
                                key={`entity:${item.name}`}
                                {...item}
                                onHudDragEnd={handleHudDragEnd}
                                onHudDragStart={handleHudDragStart}
                            />
                        );
                    } else if (item.type === 'picker') {
                        return (
                            <SubPickerButton
                                key={`picker:${item.label}`}
                                picker={item}
                                onOpen={() => setActiveSubPicker(item)}
                            />
                        );
                    } else {
                        return null;
                    }
                })}
            </div>
        </Popper>
    );
}

export function ItemsHud() {
    const { data: blockData } = useBlockData();
    const isSandbox = useIsSandboxGarden();
    const pickupBlock = useGameState((state) => state.pickupBlock);
    const dropTargetActive = useGameState(
        (state) => state.itemsHudDropTargetActive,
    );
    const hudItems = useMemo(
        () => getHudItems({ blockData, isSandbox }),
        [blockData, isSandbox],
    );
    const initialImagePreloads = useMemo(
        () => getNextLevelHudImagePreloads(hudItems),
        [hudItems],
    );
    const dropTargetVisible = Boolean(pickupBlock);
    const dropTargetLabel = isSandbox ? 'Obriši' : 'Recikliranje';
    // Sandbox gardens delete with no refund: the red bin, not the crate.
    const dropTargetArt = isSandbox ? 'delete' : 'recycle';
    const dropTargetTone = getBlockOptionsArtTone(dropTargetArt);

    useEffect(
        () => scheduleHudImagePreload(initialImagePreloads),
        [initialImagePreloads],
    );

    return (
        <HudCard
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
            open
            position="bottom"
            className={cx(
                'pointer-events-auto static relative mx-auto mb-1 w-fit max-w-[calc(100vw-1rem)] overflow-x-auto rounded-xl border-0 bg-background/95 shadow-xl shadow-foreground/10 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-4 motion-safe:duration-300 motion-safe:ease-out md:px-1',
                dropTargetVisible &&
                    blockOptionsDropZoneClassName(dropTargetActive),
            )}
            animateHeight
        >
            {dropTargetVisible && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-3"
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
            <Row
                spacing={1}
                className={cx(
                    'min-w-max md:px-1',
                    dropTargetVisible && 'opacity-35',
                )}
                justifyContent="center"
            >
                {hudItems.map((item, index) => {
                    if (item.type === 'separator') {
                        return (
                            <Divider
                                orientation="vertical"
                                className="h-8 mx-2"
                                // biome-ignore lint/suspicious/noArrayIndexKey: Allowed
                                key={index}
                            />
                        );
                    } else if (item.type === 'entity') {
                        return <EntityItem key={item.name} {...item} />;
                    } else if (item.type === 'picker') {
                        return <PickerItem key={item.label} {...item} />;
                    } else {
                        return null;
                    }
                })}
            </Row>
        </HudCard>
    );
}
