'use client';

import { GameIdeaIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { BlockOptionsHud } from './blockOptions/BlockOptionsHud';
import type { GardenViewMode } from './gardenViewMode';
import { useCurrentGarden } from './hooks/useCurrentGarden';
import { useCurrentUser } from './hooks/useCurrentUser';
import { useGardenPackUnitPlace } from './hooks/useGardenPackUnitPlace';
import { useHasOpened } from './hooks/useHasOpened';
import { useMarkTutorialChecklistTaskReady } from './hooks/useTutorialChecklist';
import { AccountHud } from './hud/AccountHud';
import { useAdventDateSimulation } from './hud/AdventDateSimulationProvider';
import { AdventHud } from './hud/AdventHud';
import { AudioHud } from './hud/AudioHud';
import { AutumnActivityHud } from './hud/AutumnActivityHud';
import { AutumnPhotoHud } from './hud/AutumnPhotoHud';
import { CameraHud } from './hud/CameraHud';
import { ControlsTooltipHud } from './hud/ControlsTooltipHud';
import { HudControlButton } from './hud/components/HudControlButton';
import { HudListItemPresence } from './hud/components/HudListItemPresence';
import { DebugHudDynamic } from './hud/DebugHudDynamic';
import { GardenActionHud } from './hud/GardenActionHud';
import { GardenAvatarHud } from './hud/GardenAvatarHud';
import { GardenPackStorefrontHud } from './hud/GardenPackStorefrontHud';
import { GardenTargetHighlightHud } from './hud/GardenTargetHighlightHud';
import {
    HudControlsDock,
    HudControlsDockProvider,
} from './hud/HudControlsDock';
import { InventoryHud } from './hud/InventoryHud';
import { ItemsHud } from './hud/ItemsHud';
import { LeafRakingHud } from './hud/LeafRakingHud';
import { OutletHud } from './hud/OutletHud';
import { PackLayoutPreviewHud } from './hud/PackLayoutPreviewHud';
import { PaymentSuccessfulMessage } from './hud/PaymentSuccessfulMessage';
import { RaisedBedFieldHud } from './hud/RaisedBedFieldHud';
import { RaisedBedOnboardingModal } from './hud/RaisedBedOnboardingModal';
import { SandboxEnvironmentHud } from './hud/SandboxEnvironmentHud';
import { ShoppingCartHud } from './hud/ShoppingCartHud';
import { SuncokretChatHud } from './hud/SuncokretChatHud';
import { SuncokretChatProvider } from './hud/SuncokretChatProvider';
import { SunflowersHud } from './hud/SunflowersHud';
import { TemporaryAccountAuthHud } from './hud/TemporaryAccountAuthHud';
import { TutorialChecklistHud } from './hud/TutorialChecklistHud';
import { WeatherHud } from './hud/WeatherHud';
import { WhatsNewWidget } from './hud/WhatsNewWidget';
import { useIsLocalHudPreview } from './localPreview';
import { GiftBoxModal } from './modals/GiftBoxModal';
import { WoodenSignModal } from './modals/WoodenSignModal';
import { useGameState } from './useGameState';

const OverviewModal = dynamic(() =>
    import('./modals/OverviewModal').then((module) => module.OverviewModal),
);

/**
 * Below 1280 px the bottom-left medallions stack above the item tray: side
 * by side, the game-card tray runs under them on tablets and small laptops.
 */
export const gameHudBottomBarClassName =
    'pointer-events-none absolute bottom-[var(--game-safe-area-bottom,0px)] left-[var(--game-safe-area-left,0px)] right-[var(--game-safe-area-right,0px)] flex flex-col items-center xl:block';

/**
 * The bottom-left row of cream medallions (rotate, sound, photo, help).
 * They stand on the scene 12 px from the edges on phones, 16 px on
 * tablets and 20 px on wide screens, where they sit beside the item tray;
 * a crowded phone row wraps instead of running off the screen. The item
 * tray and Suncokret's medallion keep the same insets from the bottom.
 */
export const gameHudBottomControlsClassName =
    'self-start flex flex-row flex-wrap items-end justify-start gap-2.5 pt-3 pb-2 pl-3 md:p-4 xl:p-5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-4 motion-safe:duration-300 motion-safe:ease-out xl:absolute xl:bottom-0 xl:left-0';

export const gameHudBottomItemsClassName = 'flex w-full justify-center';

const gameHudEntranceClassName =
    'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300 motion-safe:ease-out';

const gameHudCloseupBottomTransitionClassName =
    'motion-safe:transition-[opacity,transform] motion-safe:duration-300 motion-safe:ease-in-out motion-reduce:transition-none';

export function getGameHudBottomCloseupClassName(isCloseup: boolean) {
    return cx(
        gameHudCloseupBottomTransitionClassName,
        isCloseup
            ? 'pointer-events-none translate-y-[100dvh] opacity-0'
            : 'translate-y-0 opacity-100',
    );
}

export function GameHud({
    debugHud,
    noWeather,
    suppressOpeningHud,
    viewMode = '3d',
}: {
    debugHud?: boolean;
    noWeather?: boolean;
    suppressOpeningHud?: boolean;
    viewMode?: GardenViewMode;
}) {
    const [whatsNewOpenRequestId, setWhatsNewOpenRequestId] = useState(0);
    const overviewRequested = Boolean(useSearchParams().get('pregled'));
    const hasOpenedOverview = useHasOpened(overviewRequested);
    const [
        raisedBedOnboardingConfirmation,
        setRaisedBedOnboardingConfirmation,
    ] = useState<{
        confirmed: boolean;
        gardenId: number | null;
    }>({ confirmed: false, gardenId: null });
    const packLayoutActive = useGameState(
        (state) =>
            state.packLayoutPreview !== null || state.packLayoutPreviewLocked,
    );
    const isCloseup = useGameState((state) => state.view) === 'closeup';
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const cancelPackPreview = useGameState(
        (state) => state.setPackLayoutPreview,
    );
    const packPreviewLocked = useGameState(
        (state) => state.packLayoutPreviewLocked,
    );
    useEffect(() => {
        if (
            (viewMode !== '3d' || gardenAvatarView !== 'overview') &&
            !packPreviewLocked
        )
            cancelPackPreview(null);
    }, [viewMode, gardenAvatarView, packPreviewLocked, cancelPackPreview]);
    const blockExpandActive = useGameState(
        (state) => state.blockEditing?.mode === 'expand',
    );
    const closeBlockEditing = useGameState((state) => state.closeBlockEditing);
    useEffect(() => {
        // The 2D overview has no block editing (pop-up, move, Expand).
        if (viewMode !== '3d') closeBlockEditing();
    }, [viewMode, closeBlockEditing]);
    const packPlacementMutation = useGardenPackUnitPlace();
    const packPlacement = {
        place: packPlacementMutation.mutateAsync,
        isPending: packPlacementMutation.isPending,
        error: packPlacementMutation.error,
    };
    const { data: currentGarden } = useCurrentGarden();
    const { data: currentUser } = useCurrentUser();
    const markTutorialChecklistTaskReady = useMarkTutorialChecklistTaskReady();
    const isSandbox = Boolean(currentGarden?.isSandbox);
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const isLocalHudPreview = useIsLocalHudPreview();
    const showGameHud = !isLocalSandbox || isLocalHudPreview;
    const chatEnabled = Boolean(currentGarden) && !isSandbox && !isLocalSandbox;
    const showAccountEconomy =
        !isLocalSandbox && (!isSandbox || Boolean(currentUser?.isTemporary));
    const showAdventSimulation = useAdventDateSimulation().active;
    const showLoadedAccountEconomy =
        Boolean(currentGarden) && showAccountEconomy;
    const closeupHiddenHudClassName = cx(
        'empty:hidden',
        isCloseup && 'hidden md:block',
    );
    const currentGardenId = currentGarden?.id ?? null;
    const raisedBedOnboardingAvailable = Boolean(currentGarden) && !isSandbox;
    const raisedBedOnboardingChecklistResolved =
        raisedBedOnboardingConfirmation.confirmed &&
        raisedBedOnboardingConfirmation.gardenId === currentGardenId;
    const raisedBedOnboardingEnabled =
        !suppressOpeningHud &&
        !raisedBedOnboardingChecklistResolved &&
        !isSandbox;
    const openingFlowComplete =
        !suppressOpeningHud &&
        (isSandbox || raisedBedOnboardingChecklistResolved);
    const whatsNewHudEnabled =
        !isLocalSandbox && !suppressOpeningHud && openingFlowComplete;

    // `BlockOptionsHud` keeps one place in every view (below), so a view
    // switch never remounts it: a pending Expand keeps its state.
    if (gardenAvatarView !== 'overview') {
        // Interacting with a garden box or a sign while walking has to open its
        // modal right away, so those keep rendering without their HUD shells.
        return withBlockOptionsHud(
            <>
                {!isLocalSandbox && currentUser?.isTemporary ? (
                    <TemporaryAccountAuthHud />
                ) : null}
                <GardenAvatarHud />
                {showAccountEconomy && (
                    <InventoryHud
                        hideTrigger
                        packPlacement={packPlacement}
                        previewLayouts={false}
                    />
                )}
                <WoodenSignModal />
                <PackLayoutPreviewHud />
                {debugHud && viewMode === '3d' ? <DebugHudDynamic /> : null}
            </>,
        );
    }

    return withBlockOptionsHud(
        <SuncokretChatProvider enabled={chatEnabled} gardenId={currentGardenId}>
            {!isLocalSandbox && (
                <GardenActionHud enabled={openingFlowComplete} />
            )}
            {!isLocalSandbox && !isCloseup && currentUser?.isTemporary ? (
                <TemporaryAccountAuthHud />
            ) : null}
            <div
                data-game-hud-top-left
                inert={packLayoutActive || blockExpandActive ? true : undefined}
                className={cx(
                    'pointer-events-none [&>*]:pointer-events-auto absolute top-[calc(var(--game-safe-area-top,0px)+0.5rem)] left-[calc(var(--game-safe-area-left,0px)+0.5rem)] flex flex-col items-start gap-3 [&>*:first-child]:mb-1',
                    gameHudEntranceClassName,
                    'motion-safe:slide-in-from-left-4',
                )}
            >
                {showGameHud && (
                    // On phones the raised bed's title bar takes this place
                    // while a bed is open. The card keeps its room, so the
                    // buttons under it stay where they are.
                    <div className={cx(isCloseup && 'max-md:invisible')}>
                        <AccountHud
                            readOnly={isLocalHudPreview}
                            viewMode={viewMode}
                        />
                    </div>
                )}
                {!isLocalSandbox && raisedBedOnboardingAvailable && (
                    <RaisedBedOnboardingModal
                        autoOpen={raisedBedOnboardingEnabled}
                        enabled
                        onApplied={() =>
                            markTutorialChecklistTaskReady.mutate(
                                'complete-first-raised-bed-onboarding',
                            )
                        }
                        onResolved={() =>
                            setRaisedBedOnboardingConfirmation({
                                confirmed: true,
                                gardenId: currentGardenId,
                            })
                        }
                    />
                )}
                {!isLocalSandbox && (
                    <TutorialChecklistHud
                        enabled={Boolean(currentGarden) && !isSandbox}
                    />
                )}
                {showGameHud && (
                    <ShoppingCartHud
                        enabled={showLoadedAccountEconomy || isLocalHudPreview}
                    />
                )}
                {(!isLocalSandbox || showAdventSimulation) && (
                    <div className={closeupHiddenHudClassName}>
                        <AdventHud
                            showTrigger={
                                showLoadedAccountEconomy || showAdventSimulation
                            }
                        />
                    </div>
                )}
                {showGameHud && (
                    <HudListItemPresence
                        className={closeupHiddenHudClassName}
                        visible={
                            showLoadedAccountEconomy ||
                            Boolean(isLocalHudPreview && currentGarden)
                        }
                    >
                        <InventoryHud
                            packPlacement={
                                isLocalHudPreview ? undefined : packPlacement
                            }
                            previewLayouts={
                                !isLocalHudPreview && viewMode === '3d'
                            }
                        />
                    </HudListItemPresence>
                )}
                {!isLocalSandbox && (
                    <HudListItemPresence
                        className={closeupHiddenHudClassName}
                        visible={showLoadedAccountEconomy}
                    >
                        <GardenPackStorefrontHud />
                    </HudListItemPresence>
                )}
                {!isLocalSandbox && (
                    <HudListItemPresence
                        className={closeupHiddenHudClassName}
                        visible={showLoadedAccountEconomy}
                    >
                        <AutumnActivityHud />
                    </HudListItemPresence>
                )}
                {!isLocalSandbox && (
                    <OutletHud
                        className={closeupHiddenHudClassName}
                        enabled={showLoadedAccountEconomy}
                    />
                )}
            </div>
            <div
                data-game-hud-top-right
                className={cx(
                    'pointer-events-none [&>*]:pointer-events-auto absolute top-[calc(var(--game-safe-area-top,0px)+0.5rem)] right-[calc(var(--game-safe-area-right,0px)+0.5rem)] flex items-end flex-col-reverse gap-3 md:flex-row md:items-center',
                    gameHudEntranceClassName,
                    'motion-safe:slide-in-from-right-4',
                )}
            >
                <div className={closeupHiddenHudClassName}>
                    {isSandbox && !isLocalHudPreview ? (
                        <SandboxEnvironmentHud />
                    ) : (
                        <WeatherHud noWeather={noWeather} />
                    )}
                </div>
                {(showAccountEconomy || isLocalHudPreview) && (
                    <SunflowersHud
                        compactOnPhones={isCloseup}
                        readOnly={isLocalHudPreview}
                        showDailyRewardShortcut={
                            currentUser?.isTemporary === false
                        }
                    />
                )}
            </div>
            {/* On phones Suncokret makes way while the button row is out. */}
            <HudControlsDockProvider>
                {chatEnabled && (
                    <div
                        data-game-hud-bottom-right
                        className={cx(
                            // The same insets as the bottom-left medallions: on
                            // phones it stands just above the tray, like them.
                            'pointer-events-none absolute right-[calc(var(--game-safe-area-right,0px)+0.75rem)] bottom-[calc(var(--game-safe-area-bottom,0px)+0.5rem)] z-40 md:right-[calc(var(--game-safe-area-right,0px)+1rem)] md:bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] xl:right-[calc(var(--game-safe-area-right,0px)+1.25rem)] xl:bottom-[calc(var(--game-safe-area-bottom,0px)+1.25rem)]',
                            gameHudEntranceClassName,
                            'motion-safe:slide-in-from-right-4',
                        )}
                    >
                        <SuncokretChatHud
                            showGardenUpdates={
                                openingFlowComplete &&
                                currentUser?.isTemporary === false
                            }
                        />
                    </div>
                )}
                <div className={gameHudBottomBarClassName}>
                    <div
                        data-game-hud-bottom-controls
                        aria-hidden={
                            isCloseup || packLayoutActive || blockExpandActive
                        }
                        inert={
                            isCloseup || packLayoutActive || blockExpandActive
                                ? true
                                : undefined
                        }
                        className={cx(
                            gameHudBottomControlsClassName,
                            getGameHudBottomCloseupClassName(isCloseup),
                        )}
                    >
                        <HudControlsDock>
                            <CameraHud />
                            {viewMode === '3d' ? <AudioHud /> : null}
                            {viewMode === '3d' ? <AutumnPhotoHud /> : null}
                            {viewMode === '3d' ? <LeafRakingHud /> : null}
                            {viewMode === '3d' ? (
                                <ControlsTooltipHud isCloseup={isCloseup} />
                            ) : null}
                            {whatsNewHudEnabled && (
                                <HudControlButton
                                    icon={<GameIdeaIcon />}
                                    label="Što je novo"
                                    onClick={() =>
                                        setWhatsNewOpenRequestId(
                                            (current) => current + 1,
                                        )
                                    }
                                />
                            )}
                        </HudControlsDock>
                    </div>
                    <div
                        data-game-hud-bottom-items
                        aria-hidden={
                            isCloseup || packLayoutActive || blockExpandActive
                        }
                        inert={
                            isCloseup || packLayoutActive || blockExpandActive
                                ? true
                                : undefined
                        }
                        className={cx(
                            gameHudBottomItemsClassName,
                            getGameHudBottomCloseupClassName(isCloseup),
                        )}
                    >
                        <ItemsHud
                            preloadOnIdle={
                                !suppressOpeningHud &&
                                !isCloseup &&
                                !packLayoutActive &&
                                !blockExpandActive
                            }
                        />
                    </div>
                </div>
            </HudControlsDockProvider>
            {showGameHud && (
                <RaisedBedFieldHud
                    instantTransition={viewMode === '2d'}
                    show2DPlaceholder={viewMode === '2d'}
                />
            )}
            {showGameHud && hasOpenedOverview && (
                <OverviewModal readOnly={isLocalHudPreview} />
            )}
            {!isLocalSandbox && <GiftBoxModal />}
            <WoodenSignModal />
            {!isLocalSandbox && !suppressOpeningHud && (
                <>
                    <GardenTargetHighlightHud />
                    <WhatsNewWidget
                        enabled={openingFlowComplete}
                        openRequestId={whatsNewOpenRequestId}
                    />
                </>
            )}
            {!isLocalSandbox && <PaymentSuccessfulMessage />}
            <PackLayoutPreviewHud />
            {debugHud && viewMode === '3d' ? <DebugHudDynamic /> : null}
        </SuncokretChatProvider>,
    );
}

/** The view's HUD, then `BlockOptionsHud` at the same tree position. */
function withBlockOptionsHud(viewHud: ReactNode) {
    return (
        <>
            {viewHud}
            <BlockOptionsHud />
        </>
    );
}
