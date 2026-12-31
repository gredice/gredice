'use client';

import { cx } from '@gredice/ui/utils';
import {
    type HTMLAttributes,
    lazy,
    memo,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { type Group, Vector3 } from 'three';
import { BlockOptionsScene } from './blockOptions/BlockOptionsScene';
import { useControlledSandbox } from './controlledSandbox';
import { BlockInteractionLayer } from './controls/BlockInteractionLayer';
import { BlockInteractionRegistryProvider } from './controls/BlockInteractionRegistry';
import { useCameraSnapshots } from './controls/cameraSnapshots';
import { defaultMinZoom, GameCameraRig } from './controls/GameCameraRig';
import { HudPlacementDragPreview } from './controls/HudPlacementDragPreview';
import { PendingHudPlacementPreview } from './controls/PendingHudPlacementPreview';
import { CosmeticLeafRaking } from './cosmeticLeafRaking/CosmeticLeafRaking';
import { ProfileFaunaFrameContext } from './entities/animals/FaunaRuntimeProvider';
import { DetailedInspectionFarmer } from './entities/avatar/DetailedInspectionFarmer';
import { GardenAvatar } from './entities/avatar/GardenAvatar';
import {
    gardenAvatarAssetsById,
    resolveGardenAvatarAsset,
} from './entities/avatar/gardenAvatarAssets';
import type { GardenAvatarInteractionResult } from './entities/avatar/gardenAvatarInteractions';
import { Bats } from './entities/bats/Bats';
import { Bees } from './entities/bees/Bees';
import { Birds } from './entities/birds/Birds';
import { Butterflies } from './entities/butterflies/Butterflies';
import { Cats } from './entities/cats/Cats';
import { Dogs } from './entities/dogs/Dogs';
import { EntityBlockPresenceGate } from './entities/EntityBlockPresenceGate';
import { EntityInstances } from './entities/EntityInstances';
import {
    Chickens,
    Goats,
    LegacySheep,
    Piglets,
    Sheep,
} from './entities/farmAnimals/FarmAnimals';
import { isFenceGateBlockName } from './entities/fenceConnections';
import { getToggledFenceGateVariant } from './entities/fenceGateState';
import { Frogs } from './entities/frogs/Frogs';
import { Hedgehogs } from './entities/hedgehogs/Hedgehogs';
import { PlacementGroundingShadows } from './entities/helpers/PlacementGroundingShadows';
import { Ladybugs } from './entities/ladybugs/Ladybugs';
import { usePathfindingResult } from './entities/pathfinding/usePathfinding';
import { HomeSpawnedPersistentPets } from './entities/persistentPets/HomeSpawnedPetActors';
import { RetainedEntityChunks } from './entities/RetainedEntityChunks';
import { RaisedBedMulchOverlays } from './entities/raisedBed/RaisedBedMulchOverlays';
import {
    SunflowerDropFlyAnimation,
    type SunflowerDropFlyOrigin,
    SunflowerDropReward,
} from './entities/SunflowerDropReward';
import { Slugs } from './entities/slugs/Slugs';
import { Squirrels } from './entities/squirrels/Squirrels';
import { WinterVisitors } from './entities/WinterVisitors';
import { FireworkBoxLaunches } from './fireworkBoxes/FireworkBoxLaunches';
import type { FireworkDebugRequest } from './fireworkBoxes/fireworkBoxDebug';
import type { GameFeatureFlags } from './GameFlagsContext';
import { GameHudDynamic } from './GameHudDynamic';
import { useGameLoading } from './GameLoadingContext';
import styles from './GameScene.module.css';
import { GameSceneDetailContext } from './GameSceneDetailContext';
import { GardenPreviewCaptureController } from './GardenPreviewCaptureController';
import {
    getGardenSceneTransitionClassName,
    useGardenSceneTransition,
} from './GardenSceneTransition';
import {
    defaultGameCameraPosition,
    defaultGameCameraZoom,
    farGameCameraZoom,
} from './gameCamera';
import { detailedInspectionFarmerMessage } from './hooks/detailedRaisedBedInspectionReports';
import { useBlockData } from './hooks/useBlockData';
import { useBlockVariant } from './hooks/useBlockVariant';
import { useClearSandboxEnvironmentOverrides } from './hooks/useClearSandboxEnvironmentOverrides';
import { type CurrentGarden, useCurrentGarden } from './hooks/useCurrentGarden';
import { useCurrentUser } from './hooks/useCurrentUser';
import { useDeferredSceneDetails } from './hooks/useDeferredSceneDetails';
import {
    type DetailedRaisedBedInspectionReport,
    useDetailedRaisedBedInspectionReports,
    useMarkDetailedRaisedBedInspectionReportsSeen,
} from './hooks/useDetailedRaisedBedInspectionReports';
import { useFocusPlacedBlock } from './hooks/useFocusPlacedBlock';
import { GameThemeScene } from './hooks/useGameThemeScene';
import { useSceneCurrentGarden } from './hooks/useSceneCurrentGarden';
import { useSyncGardenBackgroundPalette } from './hooks/useSyncGardenBackgroundPalette';
import { useWeatherNow } from './hooks/useWeatherNow';
import { DebugHudDynamic } from './hud/DebugHudDynamic';
import { DetailedRaisedBedInspectionModal } from './hud/DetailedRaisedBedInspectionModal';
import { usePendingHudPlacementActive } from './hud/pendingHudPlacement';
import { RaisedBedNotificationBubbles } from './hud/RaisedBedNotificationBubbles';
import { GardenLoadingIndicator } from './indicators/GardenLoadingIndicator';
import { PlacementGrid } from './indicators/PlacementGrid';
import {
    useNewYearShow,
    useNewYearShowStore,
} from './newYear/newYearShowStore';
import { isOperationVisualRewardDebugProfile } from './operationVisualRewardDebugProfile';
import { ParticleSystemProvider } from './particles/ParticleSystem';
import {
    type AdaptiveHighQualityLevelProfile,
    adaptiveHighQualityLevels,
} from './scene/adaptiveHighQuality';
import { useRetainedGardenScene } from './scene/compiler/useRetainedGardenScene';
import { Environment } from './scene/Environment';
import { GameProfileController } from './scene/GameProfileController';
import { GardenInitialAssetBoundary } from './scene/GardenInitialAssetBoundary';
import { GardenInitialRevealContext } from './scene/GardenInitialRevealContext';
import { GardenInitialRevealFrame } from './scene/GardenInitialRevealFrame';
import { GardenStartupShaderPrewarmContext } from './scene/GardenStartupRender';
import {
    type GameQualityAutoProfileMetrics,
    type GameQualitySetting,
    type GameQualityTier,
    getGameQualityAutoProfileMetrics,
    resolveAutoCanvasDprCap,
    resolveGameQualityProfile,
} from './scene/gameQuality';
import { GardenInitialReveal } from './scene/gardenInitialReveal';
import { ModelLodGroup } from './scene/modelLod/ModelLodGroup';
import { EntityGridStreamContext } from './scene/resources/EntityGridStreamContext';
import { GardenSceneResourceController } from './scene/resources/GardenSceneResourceController';
import { preloadGardenStarterTerrain } from './scene/resources/preloadGardenStarterTerrain';
import { useGardenSceneManifests } from './scene/resources/useGardenSceneManifests';
import { Scene, type SceneProps } from './scene/Scene';
import { SceneBlockDataProvider } from './scene/SceneBlockDataProvider';
import { StaticOpaqueSceneCacheOcclusionFixture } from './scene/StaticOpaqueSceneCacheOcclusionFixture';
import type { WeatherDebugOptions } from './scene/weather/weatherDebug';
import { createProfileActivityClock } from './scene/webgpu/profileActivityClock';
import {
    createStaticPacketPreviewConfig,
    StaticPacketPreviewContext,
} from './scene/webgpu/staticPacketPreviewContext';
import { GamePresence } from './shared-ui/game-motion';
import type { Block } from './types/Block';
import type { Stack } from './types/Stack';
import {
    type GameState,
    isStagedScene,
    type MockGardenProfile,
    useGameState,
    type WinterMode,
} from './useGameState';
import { useRaisedBedCloseup } from './useRaisedBedCloseup';
import { useWoodenSignParam } from './useUrlState';

export type GameSceneProps = HTMLAttributes<HTMLDivElement> & {
    appBaseUrl?: string;
    spriteBaseUrl?: string;
    zoom?: 'far' | 'normal';
    /** Debug: initial camera zoom in pixels per world unit (overrides `zoom`). */
    cameraZoom?: number;
    cameraTarget?: [number, number, number];
    onSceneContextLost?: () => void;
    cameraPosition?: [x: number, y: number, z: number];

    // Demo purposes only
    freezeTime?: Date;
    fixedTimeSeconds?: number;
    dayNightCycleDisabled?: boolean;
    noBackground?: boolean;
    noControls?: boolean;
    hideHud?: boolean;
    suppressOpeningHud?: boolean;
    debugHud?: boolean;
    /** Debug: walk as this profile avatar's figure (an avatar id such as `rabbit`). */
    debugAvatarId?: string;
    /** Debug: start the New Year show at this second once the garden shows. */
    debugNewYearShowAt?: number;
    noWeather?: boolean;
    /** Debug weather switches (style, hidden layers, reduced motion). */
    weatherDebug?: WeatherDebugOptions;
    /** Debug: fire a firework box or one effect without a box. */
    debugFireworks?: FireworkDebugRequest;
    noSound?: boolean;
    mockGarden?: boolean;
    mockGardenProfile?: MockGardenProfile;
    localSandboxStorageKey?: string;
    localSandboxInitialStacks?: Stack[];
    localHudPreview?: boolean;
    winterMode?: WinterMode;
    weather?: Partial<GameState['weather']>;
    deferDetails?: boolean;
    /** Hold the interactive garden behind its loader through its first complete frame. */
    coordinateInitialReveal?: boolean;
    renderDetails?: boolean;
    quality?: GameQualityTier;
    initialQualitySetting?: GameQualitySetting;
    /** Quarter turns matching the initial camera, for controls and facing details. */
    initialWorldRotation?: number;

    // Development purposes
    adaptiveHighQuality?: boolean;
    authenticatedGardenQueriesEnabled?: boolean;
    continuousRenderLeasesEnabled?: boolean;
    /** Capture first overview route timing through the app's analytics provider. */
    trackAvatarFirstRoute?: boolean;
    /** Capture scene startup and sampled active rendering performance. */
    trackGardenPerformance?: boolean;
    /**
     * Keeps a slow or software GPU from blocking the page's main thread: each
     * frame waits until the GPU has finished the previous one, and the WebGL
     * context is lost only once the GPU has finished the scene's work. For a
     * scene behind interactive UI, where responsiveness matters more than the
     * frame rate.
     */
    gpuFramePacing?: boolean;
    enableGameProfileController?: boolean;
    profileWebGpuStaticPackets?: boolean;
    profileNativeWebGpu?: boolean;
    profileOpaqueRenderer?: 'webgl' | 'webgpu';
    profileFaunaEffects?: 'live' | 'stepped';
    enableStaticOpaqueSceneCacheOcclusionFixture?: boolean;
    flags?: GameFeatureFlags;
    staticOpaqueSceneCache?: boolean;
};

type GameSceneInnerProps = Omit<
    GameSceneProps,
    'initialQualitySetting' | 'initialWorldRotation'
>;
const DenseProfileActivity = lazy(
    () => import('./scene/webgpu/DenseProfileActivity'),
);
const NewYearShowScene = lazy(async () => {
    try {
        const { NewYearShowScene } = await import(
            './newYear/scene/NewYearShowScene'
        );
        return { default: NewYearShowScene };
    } catch (error) {
        // Without its chunk the show would never end. Keep the garden, and
        // let the player go on to the recap.
        console.error('Failed to load the New Year show', error);
        return { default: MissingNewYearShowScene };
    }
});

function MissingNewYearShowScene() {
    const store = useNewYearShowStore();
    useEffect(() => store.getState().leave(), [store]);
    return null;
}

/** A show belongs to the garden it started in. */
function useNewYearShowLifecycle(
    gardenId: number | undefined,
    debugStartAt: number | undefined,
) {
    const store = useNewYearShowStore();
    const shownGardenIdRef = useRef(gardenId);
    useEffect(() => {
        if (gardenId === undefined) return;
        const shownGardenId = shownGardenIdRef.current;
        shownGardenIdRef.current = gardenId;
        if (shownGardenId !== undefined && shownGardenId !== gardenId) {
            store.getState().reset();
        }
    }, [gardenId, store]);
    useEffect(() => {
        if (debugStartAt === undefined) return;
        store.getState().start({ startAtSeconds: debugStartAt });
    }, [debugStartAt, store]);
}

// Opening a bed updates the camera and HUD while the retained scene stays
// unchanged. Let each entity group react to its own props and subscriptions.
const MemoEntityInstances = memo(EntityInstances);
const MemoRetainedEntityChunks = memo(RetainedEntityChunks);

const adaptiveHighInteractionHoldMs = 350;

function useAutoQualityProfileMetrics(enabled: boolean) {
    const [metrics, setMetrics] = useState<
        GameQualityAutoProfileMetrics | undefined
    >(getGameQualityAutoProfileMetrics);

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') {
            return;
        }

        let resolutionQuery: MediaQueryList | undefined;
        const refresh = () => setMetrics(getGameQualityAutoProfileMetrics());
        const handleResolutionChange = () => {
            refresh();
            subscribeResolutionChange();
        };
        const subscribeResolutionChange = () => {
            resolutionQuery?.removeEventListener(
                'change',
                handleResolutionChange,
            );

            if (typeof window.matchMedia !== 'function') {
                resolutionQuery = undefined;
                return;
            }

            resolutionQuery = window.matchMedia(
                `(resolution: ${window.devicePixelRatio || 1}dppx)`,
            );
            resolutionQuery.addEventListener('change', handleResolutionChange);
        };

        // The viewport or display may have changed while a manual tier was active.
        handleResolutionChange();
        window.addEventListener('resize', refresh);
        window.addEventListener('orientationchange', refresh);

        return () => {
            resolutionQuery?.removeEventListener(
                'change',
                handleResolutionChange,
            );
            window.removeEventListener('resize', refresh);
            window.removeEventListener('orientationchange', refresh);
        };
    }, [enabled]);

    return metrics;
}

function useAdaptiveHighInteractionActivity(enabled: boolean) {
    const snapshots = useCameraSnapshots();
    const pendingPlacementActive = usePendingHudPlacementActive();
    const placementActive =
        useGameState(
            (state) =>
                enabled &&
                (state.isDragging ||
                    state.pickupBlock !== null ||
                    state.activeDragPreview !== null ||
                    state.hudPlacementDrag !== null ||
                    Object.keys(state.blockPlacementDropAnimations).length > 0),
        ) ||
        (enabled && pendingPlacementActive);
    const [cameraActive, setCameraActive] = useState(false);
    const cameraActiveRef = useRef(false);
    const cameraActivityTimeoutRef = useRef<number | null>(null);

    useEffect(() => {
        if (!enabled) {
            if (cameraActivityTimeoutRef.current !== null) {
                window.clearTimeout(cameraActivityTimeoutRef.current);
                cameraActivityTimeoutRef.current = null;
            }
            cameraActiveRef.current = false;
            setCameraActive(false);
            return;
        }

        let previousCameraVersion = snapshots.getState()?.version ?? null;
        const unsubscribe = snapshots.subscribe((snapshot) => {
            const cameraVersion = snapshot?.version ?? null;
            if (
                previousCameraVersion === null ||
                cameraVersion === null ||
                cameraVersion === previousCameraVersion
            ) {
                previousCameraVersion = cameraVersion;
                return;
            }
            previousCameraVersion = cameraVersion;

            if (!cameraActiveRef.current) {
                cameraActiveRef.current = true;
                setCameraActive(true);
            }
            if (cameraActivityTimeoutRef.current !== null) {
                window.clearTimeout(cameraActivityTimeoutRef.current);
            }
            cameraActivityTimeoutRef.current = window.setTimeout(() => {
                cameraActivityTimeoutRef.current = null;
                cameraActiveRef.current = false;
                setCameraActive(false);
            }, adaptiveHighInteractionHoldMs);
        });

        return () => {
            unsubscribe();
            if (cameraActivityTimeoutRef.current !== null) {
                window.clearTimeout(cameraActivityTimeoutRef.current);
                cameraActivityTimeoutRef.current = null;
            }
            cameraActiveRef.current = false;
            // Its timer is gone, so nothing else would end the activity of a
            // page that Next.js hides and shows again.
            setCameraActive(false);
        };
    }, [enabled, snapshots]);

    useEffect(
        () => () => {
            if (cameraActivityTimeoutRef.current !== null) {
                window.clearTimeout(cameraActivityTimeoutRef.current);
            }
        },
        [],
    );

    return enabled && (placementActive || cameraActive);
}

// Camera motion and placement both change the cache and quality policy.
// Keep the scene children stable while that activity starts and stops.
const MemoScene = memo(Scene);

function SceneWithActivity(
    props: Omit<SceneProps, 'adaptiveHighInteractionActive'>,
) {
    const active = useAdaptiveHighInteractionActivity(
        Boolean(props.adaptiveHighEnabled || props.staticOpaqueCacheEnabled),
    );
    return <MemoScene {...props} adaptiveHighInteractionActive={active} />;
}

// A bed link changes the URL and view in separate updates. Only data changes
// need to rebuild the scene. The camera and HUD subscribe to the view directly.
export function GameScene(props: GameSceneInnerProps) {
    const { data, isLoading, isError } = useCurrentGarden();
    useFocusPlacedBlock(data?.stacks);
    useRaisedBedCloseup(data);
    const [, setWoodenSignParam] = useWoodenSignParam();
    return (
        <GameSceneContent
            {...props}
            gardenData={data}
            gardenLoading={isLoading}
            gardenError={isError}
            setWoodenSignParam={setWoodenSignParam}
        />
    );
}

const GameSceneContent = memo(function GameSceneContent({
    gardenData,
    gardenLoading,
    gardenError,
    setWoodenSignParam,
    cameraPosition = defaultGameCameraPosition,
    cameraTarget,
    onSceneContextLost,
    zoom = 'normal',
    cameraZoom,
    noControls,
    noWeather,
    weatherDebug,
    debugFireworks,
    noBackground,
    noSound,
    hideHud,
    suppressOpeningHud,
    className,
    flags,
    debugHud,
    debugAvatarId,
    debugNewYearShowAt,
    quality,
    weather,
    deferDetails,
    coordinateInitialReveal = false,
    renderDetails: renderDetailsOverride,
    trackAvatarFirstRoute = false,
    trackGardenPerformance = false,
    adaptiveHighQuality = true,
    continuousRenderLeasesEnabled,
    enableGameProfileController,
    enableStaticOpaqueSceneCacheOcclusionFixture,
    fixedTimeSeconds,
    gpuFramePacing,
    staticOpaqueSceneCache = true,
    profileWebGpuStaticPackets,
    profileNativeWebGpu,
    profileOpaqueRenderer,
    profileFaunaEffects,
    ...rest
}: GameSceneInnerProps & {
    gardenData: CurrentGarden | null | undefined;
    gardenLoading: boolean;
    gardenError: boolean;
    setWoodenSignParam: ReturnType<typeof useWoodenSignParam>[1];
}) {
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const isMock = useGameState((state) => state.isMock);
    const isStaged = useGameState(isStagedScene);
    const authenticatedGardenQueriesEnabled = useGameState(
        (state) => state.authenticatedGardenQueriesEnabled,
    );
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const setGardenAvatarView = useGameState(
        (state) => state.setGardenAvatarView,
    );
    const setOpenGardenBoxBlockId = useGameState(
        (state) => state.setOpenGardenBoxBlockId,
    );
    const mockGardenProfile = useGameState((state) => state.mockGardenProfile);
    const gameQualitySetting = useGameState(
        (state) => state.gameQualitySetting,
    );
    const gameQualityCustomProfile = useGameState(
        (state) => state.gameQualityCustomProfile,
    );
    const weatherDisabled = noWeather || weatherVisualizationDisabled;
    const gardenAvatarEnabled = Boolean(flags?.enableGardenAvatarFlag);
    // The New Year fireworks also look from the ground, with or without the
    // avatar, so they hold the garden's own camera and picking the same way.
    const newYearShowActive = useNewYearShow((state) => state.stage !== 'idle');
    const newYearShowId = useNewYearShow((state) => state.showId);
    const groundCameraActive =
        newYearShowActive ||
        (gardenAvatarEnabled && gardenAvatarView !== 'overview');
    const deferredRenderDetails = useDeferredSceneDetails(
        deferDetails && !coordinateInitialReveal,
    );
    const renderDetails = renderDetailsOverride ?? deferredRenderDetails;
    const layout = useControlledSandbox();
    const sceneDetails = useMemo(
        () => ({
            includePendingCartPlants: !layout,
            renderDetails,
            layoutFarm: layout?.farm,
            renderOnlyPlants: layout?.plants,
            renderOnlyBedNumbers: layout?.bedNumbers,
        }),
        [renderDetails, layout],
    );
    const sceneDetailsRendered = renderDetails && zoom !== 'far';
    const shouldRenderGardenAvatar =
        gardenAvatarEnabled && sceneDetailsRendered;
    const shouldQueryAvatarProfile =
        shouldRenderGardenAvatar &&
        authenticatedGardenQueriesEnabled &&
        !isLocalSandbox &&
        !isMock;
    const {
        data: currentUser,
        fetchStatus: avatarProfileFetchStatus,
        isPending: avatarProfilePending,
    } = useCurrentUser(shouldQueryAvatarProfile);
    // Wait for the profile before mounting the avatar, so a returning player
    // loads only the model they wear, not the default first. A profile that
    // cannot load yet (offline) mounts the default instead. A mounted avatar
    // stays mounted while the profile arrives and its model loads.
    const avatarProfileSettled =
        Boolean(debugAvatarId) ||
        !shouldQueryAvatarProfile ||
        !avatarProfilePending ||
        avatarProfileFetchStatus !== 'fetching';
    const [gardenAvatarMounted, setGardenAvatarMounted] = useState(false);
    const gardenAvatarVisible =
        shouldRenderGardenAvatar &&
        (gardenAvatarMounted || avatarProfileSettled);
    if (gardenAvatarVisible !== gardenAvatarMounted) {
        setGardenAvatarMounted(gardenAvatarVisible);
    }
    const gardenAvatarAsset =
        (debugAvatarId && gardenAvatarAssetsById.get(debugAvatarId)) ||
        resolveGardenAvatarAsset(
            shouldQueryAvatarProfile ? currentUser?.avatarUrl : undefined,
        );
    const isOperationRewardDebug =
        isMock && isOperationVisualRewardDebugProfile(mockGardenProfile);
    const shouldRenderRaisedBedMulchOverlays =
        !isLocalSandbox &&
        renderDetails &&
        (zoom !== 'far' || isOperationRewardDebug);
    const [sunflowerDropFlyOrigin, setSunflowerDropFlyOrigin] =
        useState<SunflowerDropFlyOrigin | null>(null);
    const detailedInspectionReportsQuery =
        useDetailedRaisedBedInspectionReports(
            gardenData?.id,
            Boolean(gardenData?.isSandbox),
        );
    const markDetailedInspectionReportsSeen =
        useMarkDetailedRaisedBedInspectionReportsSeen();
    const [openedDetailedInspection, setOpenedDetailedInspection] = useState<{
        gardenId: number;
        reports: DetailedRaisedBedInspectionReport[];
    } | null>(null);
    const autoQuality = quality === undefined && gameQualitySetting === 'auto';
    const autoQualityProfileMetrics = useAutoQualityProfileMetrics(autoQuality);
    const [canvasDprCap, setCanvasDprCap] = useState<number>();
    const observeCanvasSize = useCallback((surface: HTMLDivElement | null) => {
        if (!surface || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return;
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) {
                setCanvasDprCap(resolveAutoCanvasDprCap(width, height));
            }
        });
        observer.observe(surface);
        return () => observer.disconnect();
    }, []);
    const qualityProfile = useMemo(() => {
        const profile = resolveGameQualityProfile(
            quality ?? gameQualitySetting,
            gameQualityCustomProfile,
            autoQualityProfileMetrics,
        );
        return autoQuality &&
            canvasDprCap !== undefined &&
            canvasDprCap < profile.dpr
            ? { ...profile, dpr: canvasDprCap }
            : profile;
    }, [
        autoQuality,
        autoQualityProfileMetrics,
        canvasDprCap,
        gameQualityCustomProfile,
        gameQualitySetting,
        quality,
    ]);
    const adaptiveHighEnabled = Boolean(
        adaptiveHighQuality &&
            qualityProfile.tier === 'high' &&
            (quality === 'high' ||
                (quality === undefined && gameQualitySetting === 'high')),
    );
    const activityClock = useMemo(
        () =>
            profileFaunaEffects
                ? createProfileActivityClock(profileFaunaEffects)
                : undefined,
        [profileFaunaEffects],
    );
    const staticPacketPreview = useMemo(() => {
        if (profileOpaqueRenderer) {
            return createStaticPacketPreviewConfig(
                qualityProfile.shadowMapSize,
                profileOpaqueRenderer === 'webgpu'
                    ? 'webgpu-opaque'
                    : 'webgl-opaque',
            );
        }
        return profileWebGpuStaticPackets
            ? createStaticPacketPreviewConfig(qualityProfile.shadowMapSize)
            : null;
    }, [
        profileOpaqueRenderer,
        profileWebGpuStaticPackets,
        qualityProfile.shadowMapSize,
    ]);
    const staticOpaqueCacheEnabled = Boolean(
        // A frame drawn from the cache is opaque, so it needs the sky.
        staticOpaqueSceneCache && !noBackground && !groundCameraActive,
    );
    const [adaptiveHighProfile, setAdaptiveHighProfile] =
        useState<AdaptiveHighQualityLevelProfile>(adaptiveHighQualityLevels.L0);

    // Load picking metadata alongside the garden query.
    const blockCatalog = useBlockData();
    const blockData = blockCatalog.data;
    const { displayedGarden: transitionedGardenData, sceneVisible } =
        useGardenSceneTransition(gardenData, coordinateInitialReveal);
    const { isPending: isBlockVariantPending, mutate: updateBlockVariant } =
        useBlockVariant(gardenData);
    const garden = useSceneCurrentGarden(transitionedGardenData);
    const matrixProfileSequence: unknown = garden
        ? Reflect.get(garden, 'matrixProfileSequence')
        : undefined;
    const retainedScene = useRetainedGardenScene(garden?.stacks, blockData);
    const appBaseUrl = useGameState((state) => state.appBaseUrl);
    const sceneManifests = useGardenSceneManifests({
        details: sceneDetailsRendered,
        displayedGardenId:
            garden === undefined ? undefined : (garden?.id ?? null),
        incomingGarden: gardenData,
        retainedScene,
    });
    const gridStream = useContext(EntityGridStreamContext);
    if (!gridStream)
        preloadGardenStarterTerrain(
            appBaseUrl,
            sceneManifests.next ?? sceneManifests.current,
        );
    const sceneFamilies = useMemo(
        () => new Set(sceneManifests.current?.families),
        [sceneManifests.current],
    );
    const fenceGateBlockIds = useMemo(
        () =>
            new Set(
                (garden?.stacks ?? []).flatMap((stack) =>
                    stack.blocks.flatMap((block) =>
                        isFenceGateBlockName(block.name) ? [block.id] : [],
                    ),
                ),
            ),
        [garden?.stacks],
    );
    const detailedInspectionReports =
        detailedInspectionReportsQuery.data?.reports;
    const detailedInspectionMessage = useMemo(
        () =>
            detailedInspectionFarmerMessage(
                detailedInspectionReports?.map(
                    (report) => report.notificationId,
                ) ?? [],
            ),
        [detailedInspectionReports],
    );
    const detailedInspectionFirstReport = detailedInspectionReports?.[0];
    const detailedInspectionTargetRaisedBedId =
        detailedInspectionFirstReport?.raisedBedId;
    const detailedInspectionTargetBlockId = garden?.raisedBeds.find(
        (raisedBed) => raisedBed.id === detailedInspectionTargetRaisedBedId,
    )?.blockId;
    const inspectionFarmerInput = useMemo(
        () =>
            detailedInspectionFirstReport
                ? {
                      blockData,
                      stacks: garden?.stacks,
                      targetBlockId: detailedInspectionTargetBlockId,
                  }
                : null,
        [
            blockData,
            detailedInspectionFirstReport,
            detailedInspectionTargetBlockId,
            garden?.stacks,
        ],
    );
    const detailedInspectionFarmerTransform = usePathfindingResult(
        'inspection',
        inspectionFarmerInput,
    );
    const openedDetailedInspectionForCurrentGarden =
        openedDetailedInspection?.gardenId === garden?.id
            ? openedDetailedInspection
            : null;
    const gardenInitialViewKey = garden?.id ?? 'default';
    const initialReveal = useMemo(
        () =>
            coordinateInitialReveal && typeof gardenInitialViewKey === 'number'
                ? new GardenInitialReveal()
                : null,
        [coordinateInitialReveal, gardenInitialViewKey],
    );
    const [revealedGarden, setRevealedGarden] =
        useState<GardenInitialReveal | null>(null);
    const initialSceneReady =
        initialReveal === null || initialReveal === revealedGarden;
    const blockSurfaces = useRef<Group>(null);
    const gardenInitialHomeCameraRef = useRef<{
        key: string | number;
        homeCamera: CurrentGarden['homeCamera'];
    } | null>(null);
    if (gardenInitialHomeCameraRef.current?.key !== gardenInitialViewKey) {
        gardenInitialHomeCameraRef.current = {
            key: gardenInitialViewKey,
            homeCamera: garden?.homeCamera ?? null,
        };
    }
    const gardenHomeCamera =
        gardenInitialHomeCameraRef.current.homeCamera ?? undefined;
    const sceneCameraPosition = useMemo(
        () => new Vector3(...(gardenHomeCamera?.position ?? cameraPosition)),
        [cameraPosition, gardenHomeCamera],
    );
    const sceneCameraTarget = useMemo(
        () =>
            gardenHomeCamera
                ? new Vector3(...gardenHomeCamera.target)
                : cameraTarget
                  ? new Vector3(...cameraTarget)
                  : undefined,
        [gardenHomeCamera, cameraTarget],
    );
    const sceneCameraZoom =
        cameraZoom ??
        gardenHomeCamera?.zoom ??
        (zoom === 'far' ? farGameCameraZoom : defaultGameCameraZoom);
    const gardenBackgroundPalette = garden?.backgroundPalette;
    useClearSandboxEnvironmentOverrides(garden);
    useSyncGardenBackgroundPalette(gardenBackgroundPalette);
    const initialWeather = useWeatherNow(
        (!isLocalSandbox || !!layout) &&
            !weatherDisabled &&
            !weather &&
            garden !== undefined,
        garden?.farmId,
    );
    useEffect(() => {
        if (
            !gardenAvatarEnabled &&
            !newYearShowActive &&
            gardenAvatarView !== 'overview'
        ) {
            setGardenAvatarView('overview');
        }
    }, [
        gardenAvatarEnabled,
        gardenAvatarView,
        newYearShowActive,
        setGardenAvatarView,
    ]);
    useNewYearShowLifecycle(
        gardenData?.id,
        garden && blockData && initialSceneReady && sceneVisible
            ? debugNewYearShowAt
            : undefined,
    );
    const isLoading = gardenLoading && transitionedGardenData === undefined;
    const interactWithAvatarBlock = useCallback(
        (block: Block): GardenAvatarInteractionResult => {
            if (isFenceGateBlockName(block.name)) {
                if (!isBlockVariantPending) {
                    updateBlockVariant({
                        blockId: block.id,
                        variant: getToggledFenceGateVariant(block),
                    });
                }
                return 'handled';
            }
            if (block.name === 'GardenBox' && !isLocalSandbox) {
                setOpenGardenBoxBlockId(block.id);
                return 'opened-ui';
            }
            if (block.name === 'WoodenSign') {
                setWoodenSignParam(block.id);
                return 'opened-ui';
            }
            return 'ignored';
        },
        [
            isLocalSandbox,
            isBlockVariantPending,
            setOpenGardenBoxBlockId,
            setWoodenSignParam,
            updateBlockVariant,
        ],
    );

    const loadingContext = useGameLoading();
    const performanceTelemetryEnabled =
        trackGardenPerformance && !isMock && !isLocalSandbox;
    const sceneLoadTelemetry = performanceTelemetryEnabled
        ? loadingContext?.sceneLoadTelemetry
        : undefined;
    useEffect(() => {
        if (!sceneLoadTelemetry) return;
        if (gardenData) {
            sceneLoadTelemetry.markDataReady(
                gardenData.stacks.length,
                qualityProfile.tier,
            );
        } else if (gardenError) {
            sceneLoadTelemetry.finish('data_error');
        } else if (gardenData === null) {
            sceneLoadTelemetry.finish('no_garden');
        }
    }, [gardenData, gardenError, qualityProfile.tier, sceneLoadTelemetry]);
    useLayoutEffect(() => {
        loadingContext?.setLoadingStage?.(initialReveal ?? 'garden');
        loadingContext?.setIsReady(!isLoading && initialSceneReady);
        return () => loadingContext?.setIsReady(false);
    }, [initialReveal, initialSceneReady, isLoading, loadingContext]);

    if (isLoading) {
        return loadingContext ? null : (
            <GardenLoadingIndicator
                progressStage={coordinateInitialReveal ? 'garden' : undefined}
            />
        );
    }

    const showDebugHud = debugHud ?? Boolean(flags?.enableDebugHudFlag);

    function markDetailedInspectionSeen(
        inspection: NonNullable<
            typeof openedDetailedInspectionForCurrentGarden
        >,
    ) {
        markDetailedInspectionReportsSeen.mutate({
            gardenId: inspection.gardenId,
            notificationIds: inspection.reports.map(
                (report) => report.notificationId,
            ),
        });
    }

    function openDetailedInspectionReports() {
        if (!garden || !detailedInspectionReports?.length) {
            return;
        }

        const inspection = {
            gardenId: garden.id,
            reports: detailedInspectionReports,
        };
        markDetailedInspectionReportsSeen.reset();
        setOpenedDetailedInspection(inspection);
        markDetailedInspectionSeen(inspection);
    }

    const content = (
        <div
            ref={
                autoQuality && qualityProfile.tier === 'medium'
                    ? observeCanvasSize
                    : undefined
            }
            className={cx(
                styles.interactionSurface,
                // The Garden fades in as its loader fades out; previews and
                // embeds, which have no loader to hand over from, fade in
                // slowly. Neither moves under reduced motion.
                coordinateInitialReveal
                    ? cx(
                          'transition-opacity duration-300 ease-out motion-reduce:transition-none',
                          !initialSceneReady && 'opacity-0',
                      )
                    : 'motion-safe:animate-in motion-safe:duration-1000 motion-safe:fade-in',
                className,
            )}
            {...rest}
            inert={!initialSceneReady || rest.inert}
        >
            <GameSceneDetailContext.Provider value={sceneDetails}>
                <SceneWithActivity
                    onContextLost={onSceneContextLost}
                    adaptiveAmbientEnabled={
                        autoQuality &&
                        qualityProfile.tier === 'medium' &&
                        // Only the interactive Garden coordinates its reveal.
                        // Previews behind sign-in and embeds keep their cadence.
                        coordinateInitialReveal &&
                        initialSceneReady &&
                        sceneVisible &&
                        !noControls &&
                        !weatherDebug?.reducedMotion
                    }
                    adaptiveHighEnabled={adaptiveHighEnabled}
                    adaptiveHighProfileControlEnabled={Boolean(
                        enableGameProfileController && adaptiveHighEnabled,
                    )}
                    adaptiveHighProfile={adaptiveHighProfile}
                    onAdaptiveHighProfileChange={setAdaptiveHighProfile}
                    debugStats={showDebugHud}
                    profileStats={Boolean(enableGameProfileController)}
                    continuousRenderLeasesEnabled={
                        continuousRenderLeasesEnabled
                    }
                    fixedTimeSeconds={fixedTimeSeconds}
                    gpuFramePacing={gpuFramePacing}
                    nativeWebGpu={
                        profileNativeWebGpu ?? flags?.enableGardenWebGpuFlag
                    }
                    position={sceneCameraPosition}
                    quality={qualityProfile}
                    staticOpaqueCacheEnabled={staticOpaqueCacheEnabled}
                    zoom={sceneCameraZoom}
                    className={getGardenSceneTransitionClassName(
                        sceneVisible || !initialSceneReady,
                        // On a switch the surface is still fading out. Hide
                        // the canvas at once, so nobody sees the new garden
                        // before all of it is drawn.
                        initialSceneReady
                            ? '!absolute'
                            : '!absolute invisible !transition-none',
                    )}
                    data-scene-garden-id={garden?.id}
                    data-scene-visible={sceneVisible}
                >
                    {enableGameProfileController ? (
                        <GameProfileController
                            displayedGardenId={garden?.id}
                            displayedMatrixProfileSequence={
                                typeof matrixProfileSequence === 'number'
                                    ? matrixProfileSequence
                                    : undefined
                            }
                        />
                    ) : null}
                    {initialReveal && !initialSceneReady && (
                        <GardenInitialRevealFrame
                            hasPlacedBlocks={retainedScene.blocks.size > 0}
                            onReveal={setRevealedGarden}
                            prerequisitesReady={
                                avatarProfileSettled &&
                                (!blockCatalog.isPending ||
                                    blockCatalog.fetchStatus !== 'fetching') &&
                                (!initialWeather.isPending ||
                                    initialWeather.fetchStatus !== 'fetching')
                            }
                            profile={Boolean(enableGameProfileController)}
                            reveal={initialReveal}
                            sceneVisible={sceneVisible}
                        />
                    )}
                    <GardenSceneResourceController
                        appBaseUrl={appBaseUrl}
                        current={sceneManifests.current}
                        initialReveal={initialReveal}
                        interactive={sceneVisible && initialSceneReady}
                        next={sceneManifests.next}
                        sceneLoadTelemetry={sceneLoadTelemetry}
                    />
                    <ParticleSystemProvider
                        profileStep={activityClock?.readDelta}
                    >
                        <BlockInteractionRegistryProvider>
                            <PlacementGrid />
                            <CosmeticLeafRaking noSound={noSound} />
                            <FireworkBoxLaunches
                                debug={debugFireworks}
                                gardenId={garden?.id}
                                noSound={noSound}
                                quality={qualityProfile}
                                weatherDebug={weatherDebug}
                            />
                            {!hideHud ? <HudPlacementDragPreview /> : null}
                            {!hideHud ? (
                                <PendingHudPlacementPreview
                                    blockSurfaces={blockSurfaces}
                                />
                            ) : null}
                            {!hideHud ? <BlockOptionsScene /> : null}
                            <Environment
                                displayedBlocks={retainedScene.blocks}
                                displayedStacks={retainedScene.stacks}
                                noBackground={noBackground}
                                noWeather={weatherDisabled}
                                noSound={noSound}
                                quality={qualityProfile}
                                weather={weather}
                                weatherDebug={weatherDebug}
                            />
                            {garden ? (
                                <GameThemeScene owner="foreground" />
                            ) : null}
                            {garden && newYearShowActive ? (
                                <Suspense fallback={null}>
                                    <NewYearShowScene
                                        key={newYearShowId}
                                        blockData={blockData}
                                        gardenId={garden.id}
                                        gardenPalette={gardenBackgroundPalette}
                                        noSound={noSound}
                                        qualityProfile={qualityProfile}
                                        snowAccumulation={
                                            weather?.snowAccumulation
                                        }
                                        stacks={retainedScene.stacks}
                                    />
                                </Suspense>
                            ) : null}
                            {enableStaticOpaqueSceneCacheOcclusionFixture &&
                            staticOpaqueCacheEnabled ? (
                                <StaticOpaqueSceneCacheOcclusionFixture />
                            ) : null}
                            <PlacementGroundingShadows
                                stacks={retainedScene.stacks}
                            />
                            <ModelLodGroup name="GameScene:Entities">
                                <group ref={blockSurfaces}>
                                    <MemoRetainedEntityChunks
                                        scene={retainedScene}
                                        shareInteractionActions={
                                            !noControls && Boolean(garden)
                                        }
                                        farmId={garden?.farmId}
                                        noControl={noControls}
                                        weather={weather}
                                        weatherDisabled={weatherDisabled}
                                    />
                                    {shouldRenderRaisedBedMulchOverlays && (
                                        <EntityBlockPresenceGate
                                            names={['Raised_Bed']}
                                            stacks={retainedScene.stacks}
                                        >
                                            <RaisedBedMulchOverlays
                                                quality={qualityProfile}
                                            />
                                        </EntityBlockPresenceGate>
                                    )}
                                    <MemoEntityInstances
                                        deferGroundDecorations={
                                            !coordinateInitialReveal
                                        }
                                        farmId={garden?.farmId}
                                        gardenId={garden?.id}
                                        quality={qualityProfile}
                                        renderGroundDecorations={
                                            renderDetails && zoom !== 'far'
                                        }
                                        stacks={retainedScene.stacks}
                                        renderDetails={renderDetails}
                                        weather={weather}
                                        weatherDisabled={weatherDisabled}
                                    />
                                </group>
                                <GardenInitialAssetBoundary>
                                    <Hedgehogs
                                        enabled={
                                            renderDetails && zoom !== 'far'
                                        }
                                        stacks={retainedScene.stacks}
                                        gardenId={garden?.id}
                                        quality={qualityProfile}
                                        weather={weather}
                                    />
                                </GardenInitialAssetBoundary>
                                {renderDetails && zoom !== 'far' && (
                                    <Suspense fallback={null}>
                                        <SunflowerDropReward
                                            enabled={!isLocalSandbox && !isMock}
                                            garden={garden}
                                            onClaimed={
                                                setSunflowerDropFlyOrigin
                                            }
                                        />
                                    </Suspense>
                                )}
                                <BlockInteractionLayer
                                    scene={retainedScene}
                                    controlsEnabled={
                                        !noControls && !groundCameraActive
                                    }
                                    sharedControllerEnabled
                                    stacks={retainedScene.stacks}
                                />
                                {!isStaged &&
                                    sceneDetailsRendered &&
                                    blockData && (
                                        <GardenInitialAssetBoundary>
                                            <WinterVisitors
                                                stacks={retainedScene.stacks}
                                                blockData={blockData}
                                            />
                                        </GardenInitialAssetBoundary>
                                    )}
                                {renderDetails && zoom !== 'far' && (
                                    <GardenInitialAssetBoundary>
                                        {activityClock ? (
                                            garden &&
                                            blockData && (
                                                <DenseProfileActivity
                                                    clock={activityClock}
                                                    garden={garden}
                                                    blockData={blockData}
                                                    groundDecorationDensity={
                                                        qualityProfile.groundDecorationDensity
                                                    }
                                                />
                                            )
                                        ) : (
                                            <Birds
                                                stacks={retainedScene.stacks}
                                            />
                                        )}
                                    </GardenInitialAssetBoundary>
                                )}
                                {renderDetails && zoom !== 'far' && (
                                    <GardenInitialAssetBoundary>
                                        <Squirrels
                                            seasonalEffectsEnabled={
                                                !weatherDisabled
                                            }
                                            farmId={garden?.farmId}
                                            stacks={retainedScene.stacks}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {sceneFamilies.has('fauna:frogs') && (
                                    <GardenInitialAssetBoundary>
                                        <Frogs
                                            gardenId={garden?.id}
                                            stacks={retainedScene.stacks}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {renderDetails && zoom !== 'far' && (
                                    <GardenInitialAssetBoundary>
                                        <Bats
                                            farmId={garden?.farmId}
                                            gardenId={garden?.id}
                                            stacks={retainedScene.stacks}
                                            weather={weather}
                                            weatherDisabled={weatherDisabled}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {sceneFamilies.has('fauna:cats') && (
                                    <GardenInitialAssetBoundary>
                                        <Cats
                                            farmId={garden?.farmId}
                                            stacks={retainedScene.stacks}
                                            weather={weather}
                                            weatherDisabled={weatherDisabled}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {sceneFamilies.has('fauna:dogs') && (
                                    <GardenInitialAssetBoundary>
                                        <Dogs
                                            farmId={garden?.farmId}
                                            stacks={retainedScene.stacks}
                                            weather={weather}
                                            weatherDisabled={weatherDisabled}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {renderDetails && zoom !== 'far' && (
                                    <>
                                        {sceneFamilies.has(
                                            'fauna:chickens',
                                        ) && (
                                            <GardenInitialAssetBoundary>
                                                <Chickens
                                                    farmId={garden?.farmId}
                                                    stacks={
                                                        retainedScene.stacks
                                                    }
                                                    weather={weather}
                                                    weatherDisabled={
                                                        weatherDisabled
                                                    }
                                                />
                                            </GardenInitialAssetBoundary>
                                        )}
                                        {sceneFamilies.has('fauna:piglets') && (
                                            <GardenInitialAssetBoundary>
                                                <Piglets
                                                    farmId={garden?.farmId}
                                                    stacks={
                                                        retainedScene.stacks
                                                    }
                                                    weather={weather}
                                                    weatherDisabled={
                                                        weatherDisabled
                                                    }
                                                />
                                            </GardenInitialAssetBoundary>
                                        )}
                                        <GardenInitialAssetBoundary>
                                            <Goats
                                                farmId={garden?.farmId}
                                                stacks={retainedScene.stacks}
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            <Sheep
                                                farmId={garden?.farmId}
                                                stacks={retainedScene.stacks}
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            <LegacySheep
                                                farmId={garden?.farmId}
                                                stacks={retainedScene.stacks}
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            <HomeSpawnedPersistentPets
                                                stacks={retainedScene.stacks}
                                            />
                                        </GardenInitialAssetBoundary>
                                    </>
                                )}
                                {gardenAvatarVisible && (
                                    <GardenInitialAssetBoundary>
                                        <GardenAvatar
                                            assetName={gardenAvatarAsset}
                                            firstRouteAnalyticsQualityTier={
                                                trackAvatarFirstRoute &&
                                                !isMock &&
                                                !isLocalSandbox
                                                    ? qualityProfile.tier
                                                    : undefined
                                            }
                                            interactiveBlockIds={
                                                fenceGateBlockIds
                                            }
                                            onInteractBlock={
                                                interactWithAvatarBlock
                                            }
                                            stacks={retainedScene.stacks}
                                        />
                                    </GardenInitialAssetBoundary>
                                )}
                                {!hideHud &&
                                    renderDetails &&
                                    zoom !== 'far' &&
                                    !newYearShowActive &&
                                    !openedDetailedInspectionForCurrentGarden &&
                                    detailedInspectionFirstReport &&
                                    detailedInspectionMessage &&
                                    detailedInspectionFarmerTransform && (
                                        <Suspense fallback={null}>
                                            <DetailedInspectionFarmer
                                                id={
                                                    detailedInspectionFirstReport.notificationId
                                                }
                                                message={
                                                    detailedInspectionMessage
                                                }
                                                onOpen={
                                                    openDetailedInspectionReports
                                                }
                                                transform={
                                                    detailedInspectionFarmerTransform
                                                }
                                            />
                                        </Suspense>
                                    )}
                                {!hideHud &&
                                    renderDetails &&
                                    zoom !== 'far' &&
                                    !newYearShowActive &&
                                    !openedDetailedInspectionForCurrentGarden && (
                                        <RaisedBedNotificationBubbles
                                            blockData={blockData}
                                            garden={garden}
                                        />
                                    )}
                                {renderDetails && zoom !== 'far' && (
                                    <>
                                        <GardenInitialAssetBoundary>
                                            <Bees
                                                farmId={garden?.farmId}
                                                garden={garden}
                                                groundDecorationDensity={
                                                    qualityProfile.groundDecorationDensity
                                                }
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            <Ladybugs
                                                farmId={garden?.farmId}
                                                garden={garden}
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            <Slugs
                                                farmId={garden?.farmId}
                                                garden={garden}
                                                weather={weather}
                                                weatherDisabled={
                                                    weatherDisabled
                                                }
                                            />
                                        </GardenInitialAssetBoundary>
                                        <GardenInitialAssetBoundary>
                                            {!activityClock && (
                                                <Butterflies
                                                    farmId={garden?.farmId}
                                                    garden={garden}
                                                    groundDecorationDensity={
                                                        qualityProfile.groundDecorationDensity
                                                    }
                                                    weather={weather}
                                                    weatherDisabled={
                                                        weatherDisabled
                                                    }
                                                />
                                            )}
                                        </GardenInitialAssetBoundary>
                                    </>
                                )}
                            </ModelLodGroup>
                            <GameCameraRig
                                controlsEnabled={
                                    !noControls && !groundCameraActive
                                }
                                initialPosition={sceneCameraPosition}
                                initialSnapshot={gardenHomeCamera}
                                initialTarget={sceneCameraTarget}
                                initialViewKey={gardenInitialViewKey}
                                initialZoom={sceneCameraZoom}
                                minZoom={
                                    isLocalSandbox
                                        ? Math.min(
                                              defaultMinZoom,
                                              sceneCameraZoom,
                                          )
                                        : undefined
                                }
                                interactionPerformanceQualityTier={
                                    performanceTelemetryEnabled
                                        ? qualityProfile.tier
                                        : undefined
                                }
                            />
                        </BlockInteractionRegistryProvider>
                    </ParticleSystemProvider>
                </SceneWithActivity>
            </GameSceneDetailContext.Provider>
            {!hideHud && openedDetailedInspectionForCurrentGarden ? (
                <DetailedRaisedBedInspectionModal
                    dismissError={
                        markDetailedInspectionReportsSeen.error instanceof Error
                            ? markDetailedInspectionReportsSeen.error
                            : null
                    }
                    dismissPending={markDetailedInspectionReportsSeen.isPending}
                    onClose={() => setOpenedDetailedInspection(null)}
                    onRetryDismiss={() => {
                        markDetailedInspectionReportsSeen.reset();
                        markDetailedInspectionSeen(
                            openedDetailedInspectionForCurrentGarden,
                        );
                    }}
                    open
                    reports={openedDetailedInspectionForCurrentGarden.reports}
                />
            ) : null}
            <GardenPreviewCaptureController
                enabled={!isLocalSandbox && !isMock && !newYearShowActive}
                garden={garden}
            />
            {!hideHud && (
                <GameHudDynamic
                    debugHud={showDebugHud}
                    noWeather={noWeather}
                    revealed={initialSceneReady}
                    suppressOpeningHud={
                        suppressOpeningHud || !initialSceneReady
                    }
                />
            )}
            {hideHud && showDebugHud && <DebugHudDynamic />}
            {sunflowerDropFlyOrigin && (
                <SunflowerDropFlyAnimation
                    origin={sunflowerDropFlyOrigin}
                    onDone={() => setSunflowerDropFlyOrigin(null)}
                />
            )}
        </div>
    );
    return (
        <GardenStartupShaderPrewarmContext.Provider value>
            <SceneBlockDataProvider data={blockData}>
                <GardenInitialRevealContext.Provider value={initialReveal}>
                    <StaticPacketPreviewContext.Provider
                        value={staticPacketPreview}
                    >
                        <ProfileFaunaFrameContext.Provider
                            value={activityClock?.frame}
                        >
                            {content}
                        </ProfileFaunaFrameContext.Provider>
                    </StaticPacketPreviewContext.Provider>
                </GardenInitialRevealContext.Provider>
                <GamePresence
                    appear={false}
                    motion="fade"
                    visible={!loadingContext && !initialSceneReady}
                >
                    <GardenLoadingIndicator
                        progressStage={initialReveal ?? undefined}
                    />
                </GamePresence>
            </SceneBlockDataProvider>
        </GardenStartupShaderPrewarmContext.Provider>
    );
});
