'use client';

import { GameLogoutIcon, GameProfileIcon } from '@gredice/ui/GameIcons';
import {
    ArrowUp,
    ChevronsDown,
    Eye,
    Footprints,
    ZoomIn,
    ZoomOut,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type PointerEvent, type ReactNode, useEffect } from 'react';
import { gardenAvatarCameraZoomStep } from '../entities/avatar/gardenAvatarCameraZoom';
import {
    GameMedallionButton,
    gameCardClassName,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { HudControlButton } from './components/HudControlButton';
import { GardenAvatarJoystick } from './GardenAvatarJoystick';
import { useGardenAvatarTouchControls } from './gardenAvatarTouchControls';

/** Touch buttons are pressed and held, so they must not pan or select. */
const avatarTouchActionButtonClassName = 'pointer-events-auto touch-none';

/**
 * A line icon standing in a medallion at a fixed size: no game artwork
 * shows zooming, crouching, sprinting or jumping.
 */
function MedallionLineIcon({ children }: { children: ReactNode }) {
    return (
        <span className="grid size-7 place-items-center [&>svg]:size-full">
            {children}
        </span>
    );
}

export function GardenAvatarHud() {
    const showTouchControls = useGardenAvatarTouchControls();
    const view = useGameState((state) => state.gardenAvatarView);
    const cameraZoom = useGameState((state) => state.gardenAvatarCameraZoom);
    const boatId = useGameState((state) => state.gardenAvatarBoatId);
    const seatId = useGameState((state) => state.gardenAvatarSeatId);
    const aimedBoatId = useGameState((state) => state.gardenAvatarAimedBoatId);
    const setView = useGameState((state) => state.setGardenAvatarView);
    const setBoatId = useGameState((state) => state.setGardenAvatarBoatId);
    const setSeatId = useGameState((state) => state.setGardenAvatarSeatId);
    const setSprintInput = useGameState(
        (state) => state.setGardenAvatarSprintInput,
    );
    const setCrouchInput = useGameState(
        (state) => state.setGardenAvatarCrouchInput,
    );
    const scaleCameraZoom = useGameState(
        (state) => state.scaleGardenAvatarCameraZoom,
    );
    const requestJump = useGameState((state) => state.requestGardenAvatarJump);

    useEffect(
        () => () => {
            setSprintInput(false);
            setCrouchInput(false);
        },
        [setCrouchInput, setSprintInput],
    );

    const startAction = (
        event: PointerEvent<HTMLButtonElement>,
        setActive: (active: boolean) => void,
    ) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setActive(true);
    };
    const stopAction = (
        event: PointerEvent<HTMLButtonElement>,
        setActive: (active: boolean) => void,
    ) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        setActive(false);
    };

    return (
        <div
            data-garden-avatar-camera-zoom={cameraZoom.toFixed(3)}
            className="pointer-events-none absolute inset-0 z-30 select-none"
        >
            {!showTouchControls ? (
                <div
                    className={cx(
                        'absolute top-[calc(var(--game-safe-area-top,0px)+0.75rem)] left-1/2 hidden w-max max-w-[min(44rem,calc(100vw-2rem))] -translate-x-1/2 px-4 py-1.5 text-center text-xs font-bold md:block',
                        gameCardClassName,
                    )}
                >
                    {boatId
                        ? 'W/S za vožnju · A/D za skretanje · E za izlazak iz barke · Esc za pregled'
                        : seatId
                          ? 'E ili smjer kretanja za ustajanje · Esc za pregled'
                          : 'WASD za hodanje · Shift za trčanje · Ctrl za čučanj · kotačić za zumiranje · dvaput Space za dvostruki skok · naciljaj barku i klikni za ukrcaj · Esc za izlaz'}
                </div>
            ) : null}

            <div
                aria-hidden="true"
                className={cx(
                    'absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 transition-colors',
                    aimedBoatId && !boatId ? 'text-amber-300' : 'text-white/75',
                )}
            >
                <span className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-current shadow-sm" />
                <span className="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-current shadow-sm" />
            </div>
            {aimedBoatId && !boatId ? (
                <div
                    className={cx(
                        'absolute top-[calc(50%+1.25rem)] left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 text-xs',
                        gameChipClassName,
                    )}
                >
                    Klikni za ukrcaj
                </div>
            ) : null}

            <div
                className={cx(
                    'absolute left-[calc(var(--game-safe-area-left,0px)+0.75rem)] flex items-center gap-2.5',
                    showTouchControls
                        ? 'top-[calc(var(--game-safe-area-top,0px)+0.75rem)]'
                        : 'top-[calc(var(--game-safe-area-top,0px)+0.75rem)] md:top-auto md:bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] md:left-[calc(var(--game-safe-area-left,0px)+1rem)]',
                )}
            >
                <HudControlButton
                    className="touch-none"
                    icon={
                        view === 'first-person' ? (
                            <GameProfileIcon />
                        ) : (
                            <MedallionLineIcon>
                                <Eye aria-hidden strokeWidth={2.5} />
                            </MedallionLineIcon>
                        )
                    }
                    label={
                        view === 'first-person'
                            ? 'Prikaži pogled iz trećeg lica'
                            : 'Prikaži pogled iz prvog lica'
                    }
                    onClick={() =>
                        setView(
                            view === 'first-person'
                                ? 'third-person'
                                : 'first-person',
                        )
                    }
                />
                <HudControlButton
                    className="touch-none"
                    icon={<GameLogoutIcon />}
                    label={
                        boatId
                            ? 'Izađi iz barke'
                            : seatId
                              ? 'Ustani'
                              : 'Izađi iz šetnje'
                    }
                    onClick={() =>
                        boatId
                            ? setBoatId(null)
                            : seatId
                              ? setSeatId(null)
                              : setView('overview')
                    }
                />
            </div>

            {showTouchControls ? (
                <>
                    <div className="absolute bottom-[calc(var(--game-safe-area-bottom,0px)+0.75rem)] left-[calc(var(--game-safe-area-left,0px)+0.75rem)]">
                        <GardenAvatarJoystick />
                    </div>

                    {boatId || seatId ? (
                        <div className="absolute right-[calc(var(--game-safe-area-right,0px)+0.75rem)] bottom-[calc(var(--game-safe-area-bottom,0px)+0.75rem)]">
                            <GameMedallionButton
                                className={avatarTouchActionButtonClassName}
                                icon={<GameLogoutIcon />}
                                label={boatId ? 'Izađi iz barke' : 'Ustani'}
                                onClick={() =>
                                    boatId ? setBoatId(null) : setSeatId(null)
                                }
                                size="lg"
                            />
                        </div>
                    ) : (
                        <div className="absolute right-[calc(var(--game-safe-area-right,0px)+0.75rem)] bottom-[calc(var(--game-safe-area-bottom,0px)+0.75rem)] grid grid-cols-2 gap-2.5">
                            <GameMedallionButton
                                className={avatarTouchActionButtonClassName}
                                icon={
                                    <MedallionLineIcon>
                                        <ZoomOut
                                            aria-hidden="true"
                                            strokeWidth={2.5}
                                        />
                                    </MedallionLineIcon>
                                }
                                label="Udalji kameru"
                                onClick={() =>
                                    scaleCameraZoom(
                                        1 / gardenAvatarCameraZoomStep,
                                    )
                                }
                                size="lg"
                            />
                            <GameMedallionButton
                                className={avatarTouchActionButtonClassName}
                                icon={
                                    <MedallionLineIcon>
                                        <ZoomIn
                                            aria-hidden="true"
                                            strokeWidth={2.5}
                                        />
                                    </MedallionLineIcon>
                                }
                                label="Približi kameru"
                                onClick={() =>
                                    scaleCameraZoom(gardenAvatarCameraZoomStep)
                                }
                                size="lg"
                            />
                            <GameMedallionButton
                                className={avatarTouchActionButtonClassName}
                                icon={
                                    <MedallionLineIcon>
                                        <ChevronsDown
                                            aria-hidden="true"
                                            strokeWidth={2.5}
                                        />
                                    </MedallionLineIcon>
                                }
                                label="Čučni"
                                onPointerDown={(event) =>
                                    startAction(event, setCrouchInput)
                                }
                                onPointerUp={(event) =>
                                    stopAction(event, setCrouchInput)
                                }
                                onPointerCancel={(event) =>
                                    stopAction(event, setCrouchInput)
                                }
                                size="lg"
                            />
                            <GameMedallionButton
                                className={avatarTouchActionButtonClassName}
                                icon={
                                    <MedallionLineIcon>
                                        <Footprints
                                            aria-hidden="true"
                                            strokeWidth={2.5}
                                        />
                                    </MedallionLineIcon>
                                }
                                label="Trči"
                                onPointerDown={(event) =>
                                    startAction(event, setSprintInput)
                                }
                                onPointerUp={(event) =>
                                    stopAction(event, setSprintInput)
                                }
                                onPointerCancel={(event) =>
                                    stopAction(event, setSprintInput)
                                }
                                size="lg"
                            />
                            <GameMedallionButton
                                className={cx(
                                    avatarTouchActionButtonClassName,
                                    'col-start-2',
                                )}
                                icon={
                                    <MedallionLineIcon>
                                        <ArrowUp
                                            aria-hidden="true"
                                            strokeWidth={3}
                                        />
                                    </MedallionLineIcon>
                                }
                                label="Skoči"
                                onPointerDown={(event) => {
                                    event.preventDefault();
                                    requestJump();
                                }}
                                size="lg"
                                tone="grass"
                            />
                        </div>
                    )}
                </>
            ) : null}
        </div>
    );
}
