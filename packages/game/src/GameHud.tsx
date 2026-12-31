'use client';

import { GameIdeaIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { BlockOptionsHud } from './blockOptions/BlockOptionsHud';
import { useControlledSandbox } from './controlledSandbox';
import styles from './GameHud.module.css';
import type { GardenViewMode } from './gardenViewMode';
import { useCurrentGarden } from './hooks/useCurrentGarden';
import { useCurrentUser } from './hooks/useCurrentUser';
import { useHasOpened } from './hooks/useHasOpened';
import { useMarkTutorialChecklistTaskReady } from './hooks/useTutorialChecklist';
import { AccountHud } from './hud/AccountHud';
import { useAdventDateSimulation } from './hud/AdventDateSimulationProvider';
import { AdventHud } from './hud/AdventHud';
import { AudioHud } from './hud/AudioHud';
import { AutumnPhotoHud } from './hud/AutumnPhotoHud';
import { CameraHud } from './hud/CameraHud';
import { ControlsTooltipHud } from './hud/ControlsTooltipHud';
import { HudControlButton } from './hud/components/HudControlButton';
import { HudListItemPresence } from './hud/components/HudListItemPresence';
import { DebugHudDynamic } from './hud/DebugHudDynamic';
import { GardenActionHud } from './hud/GardenActionHud';
import { GardenAvatarHud } from './hud/GardenAvatarHud';
import { GardenTargetHighlightHud } from './hud/GardenTargetHighlightHud';
import {
    HudControlsDock,
    HudControlsDockProvider,
} from './hud/HudControlsDock';
import { InventoryHud } from './hud/InventoryHud';
import { ItemsHud } from './hud/ItemsHud';
import { LeafRakingHud } from './hud/LeafRakingHud';
import { OutletHud } from './hud/OutletHud';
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
import { NewYearHud } from './newYear/hud/NewYearHud';
import { NewYearRecapLayer } from './newYear/hud/NewYearRecapLayer';
import { NewYearShowHud } from './newYear/hud/NewYearShowHud';
import { useNewYearShowActive } from './newYear/newYearShowStore';
import {
    gameMotionIndex,
    gamePopClassName,
    gamePopEachClassName,
    gameRiseInClassName,
} from './shared-ui/game-motion';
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
    'self-start flex flex-row flex-wrap items-end justify-start gap-2.5 pt-3 pb-2 pl-3 md:p-4 xl:p-5 xl:absolute xl:bottom-0 xl:left-0';

export const gameHudBottomItemsClassName = 'flex w-full justify-center';

/** How long the HUD's first pieces take to pop in, with their stagger. */
const hudRevealSettleMs = 900;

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
    revealed = true,
    suppressOpeningHud,
    viewMode = '3d',
}: {
    debugHud?: boolean;
    noWeather?: boolean;
    /**
     * Whether the garden behind the HUD shows yet. The HUD mounts while the
     * loader still covers it; its pieces wait and pop in when this turns
     * true.
     */
    revealed?: boolean;
    suppressOpeningHud?: boolean;
    viewMode?: GardenViewMode;
}) {
    const [whatsNewOpenRequestId, setWhatsNewOpenRequestId] = useState(0);
    // After the first pieces have popped in one after another, a piece that
    // joins its row later pops at once.
    const [revealSettled, setRevealSettled] = useState(false);
    useEffect(() => {
        if (!revealed) return;
        const timeoutId = window.setTimeout(
            () => setRevealSettled(true),
            hudRevealSettleMs,
        );
        return () => window.clearTimeout(timeoutId);
    }, [revealed]);
    const regionProps = {
        'data-hud-revealed': revealed ? 'true' : 'false',
        'data-hud-settled': revealSettled ? 'true' : 'false',
    };
    const overviewRequested = Boolean(useSearchParams().get('pregled'));
    const hasOpenedOverview = useHasOpened(overviewRequested);
    const [
        raisedBedOnboardingConfirmation,
        setRaisedBedOnboardingConfirmation,
    ] = useState<{
        confirmed: boolean;
        gardenId: number | null;
    }>({ confirmed: false, gardenId: null });
    const isCloseup = useGameState((state) => state.view) === 'closeup';
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const newYearShowActive = useNewYearShowActive();
    const blockExpandActive = useGameState(
        (state) => state.blockEditing?.mode === 'expand',
    );
    const closeBlockEditing = useGameState((state) => state.closeBlockEditing);
    useEffect(() => {
        // The 2D overview has no block editing (pop-up, move, Expand).
        if (viewMode !== '3d') closeBlockEditing();
    }, [viewMode, closeBlockEditing]);
    const { data: currentGarden } = useCurrentGarden();
    const { data: currentUser } = useCurrentUser();
    const markTutorialChecklistTaskReady = useMarkTutorialChecklistTaskReady();
    const isSandbox = Boolean(currentGarden?.isSandbox);
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const isMock = useGameState((state) => state.isMock);
    const isLocalHudPreview = useIsLocalHudPreview();
    const layout = useControlledSandbox();
    const showGameHud = !isLocalSandbox || isLocalHudPreview;
    const chatEnabled = Boolean(currentGarden) && !isSandbox && !isLocalSandbox;
    const showAccountEconomy =
        !isLocalSandbox && (!isSandbox || Boolean(currentUser?.isTemporary));
    const showAdventSimulation = useAdventDateSimulation().active;
    const showLoadedAccountEconomy =
        Boolean(currentGarden) && showAccountEconomy;
    // On phones a raised bed's title takes the top row, so these pieces
    // make way: they fade, then leave the layout, and pop back afterwards.
    const closeupHiddenHudClassName = cx(
        'empty:hidden',
        styles.makesWay,
        isCloseup && 'max-md:hidden max-md:opacity-0',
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

    // During the New Year show nothing else stands in front of the sky.
    if (newYearShowActive && viewMode === '3d') {
        return withSharedHud(<NewYearShowHud />);
    }

    if (gardenAvatarView !== 'overview') {
        // Interacting with a garden box or a sign while walking has to open its
        // modal right away, so those keep rendering without their HUD shells.
        return withSharedHud(
            <>
                {!isLocalSandbox && currentUser?.isTemporary ? (
                    <TemporaryAccountAuthHud />
                ) : null}
                <GardenAvatarHud />
                {showAccountEconomy && <InventoryHud hideTrigger />}
                <WoodenSignModal />
                {debugHud && viewMode === '3d' ? <DebugHudDynamic /> : null}
            </>,
        );
    }

    return withSharedHud(
        <SuncokretChatProvider enabled={chatEnabled} gardenId={currentGardenId}>
            {!isLocalSandbox && (
                <GardenActionHud enabled={openingFlowComplete} />
            )}
            {!isLocalSandbox && !isCloseup && currentUser?.isTemporary ? (
                <TemporaryAccountAuthHud />
            ) : null}
            <div
                data-game-hud-top-left
                {...regionProps}
                inert={blockExpandActive ? true : undefined}
                className={cx(
                    'pointer-events-none [&>*]:pointer-events-auto absolute top-[calc(var(--game-safe-area-top,0px)+0.5rem)] left-[calc(var(--game-safe-area-left,0px)+0.5rem)] flex flex-col items-start gap-3 [&>*:first-child]:mb-1',
                    styles.region,
                    gamePopEachClassName,
                )}
            >
                {showGameHud && (
                    // On phones the raised bed's title bar takes this place
                    // while a bed is open. The card keeps its room, so the
                    // buttons under it stay where they are. A wide card
                    // rises in; the round pieces under it pop.
                    <div
                        className={cx(
                            gameRiseInClassName,
                            'transition-[opacity,visibility] duration-150 ease-out motion-reduce:transition-none',
                            isCloseup && 'max-md:invisible max-md:opacity-0',
                        )}
                    >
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
                {viewMode === '3d' && (
                    <NewYearHud
                        className={closeupHiddenHudClassName}
                        // A garden without an account has no opening flow.
                        enabled={
                            !suppressOpeningHud &&
                            (isLocalSandbox || isMock || openingFlowComplete)
                        }
                    />
                )}
                {showGameHud && (
                    <HudListItemPresence
                        className={closeupHiddenHudClassName}
                        visible={
                            showLoadedAccountEconomy ||
                            Boolean(isLocalHudPreview && currentGarden)
                        }
                    >
                        <InventoryHud />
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
                {...regionProps}
                className={cx(
                    'pointer-events-none [&>*]:pointer-events-auto absolute top-[calc(var(--game-safe-area-top,0px)+0.5rem)] right-[calc(var(--game-safe-area-right,0px)+0.5rem)] flex items-end flex-col-reverse gap-3 md:flex-row md:items-center',
                    styles.region,
                    gamePopEachClassName,
                )}
            >
                <div className={closeupHiddenHudClassName}>
                    {layout ? (
                        <div className="flex items-start gap-1.5 md:gap-3">
                            <WeatherHud noWeather={noWeather} />
                            <SandboxEnvironmentHud allowLiveWeather />
                        </div>
                    ) : isSandbox && !isLocalHudPreview ? (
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
                        {...regionProps}
                        style={gameMotionIndex(3)}
                        className={cx(
                            // The same insets as the bottom-left medallions: on
                            // phones it stands just above the tray, like them.
                            'pointer-events-none absolute right-[calc(var(--game-safe-area-right,0px)+0.75rem)] bottom-[calc(var(--game-safe-area-bottom,0px)+0.5rem)] z-40 md:right-[calc(var(--game-safe-area-right,0px)+1rem)] md:bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] xl:right-[calc(var(--game-safe-area-right,0px)+1.25rem)] xl:bottom-[calc(var(--game-safe-area-bottom,0px)+1.25rem)]',
                            styles.region,
                            gamePopClassName,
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
                        {...regionProps}
                        aria-hidden={isCloseup || blockExpandActive}
                        inert={
                            isCloseup || blockExpandActive ? true : undefined
                        }
                        className={cx(
                            gameHudBottomControlsClassName,
                            styles.region,
                            gameRiseInClassName,
                            getGameHudBottomCloseupClassName(isCloseup),
                        )}
                    >
                        <HudControlsDock>
                            <CameraHud />
                            {viewMode === '3d' ? <AudioHud /> : null}
                            {viewMode === '3d' ? <AutumnPhotoHud /> : null}
                            {viewMode === '3d' ? <LeafRakingHud /> : null}
                            {viewMode === '3d' ? (
                                <ControlsTooltipHud
                                    isCloseup={isCloseup}
                                    onDemandOnly={!showGameHud}
                                />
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
                        {...regionProps}
                        aria-hidden={isCloseup || blockExpandActive}
                        inert={
                            isCloseup || blockExpandActive ? true : undefined
                        }
                        style={gameMotionIndex(1)}
                        className={cx(
                            gameHudBottomItemsClassName,
                            styles.region,
                            gameRiseInClassName,
                            getGameHudBottomCloseupClassName(isCloseup),
                        )}
                    >
                        <ItemsHud
                            editor={layout?.editor}
                            preloadOnIdle={
                                !suppressOpeningHud &&
                                !isCloseup &&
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
            {debugHud && viewMode === '3d' ? <DebugHudDynamic /> : null}
        </SuncokretChatProvider>,
    );
}

/**
 * The view's HUD, then what keeps one place in every view, so a view switch
 * never remounts it: a pending Expand keeps its state, and the New Year recap
 * stays open while the show under it gives way to the garden.
 */
function withSharedHud(viewHud: ReactNode) {
    return (
        <>
            {viewHud}
            <BlockOptionsHud />
            <NewYearRecapLayer />
        </>
    );
}
