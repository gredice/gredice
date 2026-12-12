import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { blockOptionsHelpCopy } from '../../blockOptions/blockOptionsCopy';
import {
    type GameTone,
    gameCardClassName,
    gameCardRuleClassName,
    gameTagClassName,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';
import { DesktopMoveControls } from './DesktopMoveControls';
import { MouseIcon } from './MouseIcon';
import { PinchGesture } from './PinchGesture';
import { RotateControls } from './RotateControls';
import { ScrollWheelIndicator } from './ScrollWheelIndicator';
import { TouchIndicator } from './TouchIndicator';
import type { DeviceType, RotateDirection } from './types';
import { VisualizationSection } from './VisualizationSection';
import { WireframeCube } from './WireframeCube';

export type ControlsVisualizationProps = {
    deviceType: DeviceType;
    /** A row above the help columns, inside the card. */
    heading?: ReactNode;
    mode?: 'edit' | 'view';
    phase: number;
};

function getActivePanKey(phase: number) {
    const x = Math.sin(phase);
    const y = Math.cos(phase);

    if (Math.abs(x) > Math.abs(y)) {
        return x > 0 ? ('ArrowRight' as const) : ('ArrowLeft' as const);
    }

    return y > 0 ? ('ArrowUp' as const) : ('ArrowDown' as const);
}

function getAccessibleDescription(
    deviceType: DeviceType,
    mode: 'edit' | 'view',
) {
    if (deviceType === 'desktop') {
        const viewDescription =
            'Pomak kamere: povucite mišem ili koristite strelice. Zum: kotačić miša. Rotacija vrta: tipke Q i W ili tipke za rotaciju.';
        return mode === 'view'
            ? viewDescription
            : `${viewDescription} Pokupi i spusti blok: drži klik na bloku, povuci ga i pusti. Rotacija bloka: dvaput klikni blok. ${blockOptionsHelpCopy.desktopHint}`;
    }

    const viewDescription =
        'Pomak kamere: povucite jednim prstom. Zum: stisnite ili raširite dva prsta. Rotacija vrta: koristite tipke za rotaciju dolje lijevo.';
    return mode === 'view'
        ? viewDescription
        : `${viewDescription} Pokupi i spusti blok: drži prst na bloku, povuci ga i pusti. Rotacija bloka: dvaput dodirni blok. ${blockOptionsHelpCopy.touchHint}`;
}

/** The tones of the block actions menu: expand, rotate, recycle, move. */
const blockActionTones: GameTone[] = ['sunflower', 'water', 'grass', 'carrot'];

function ControlsRule() {
    return <div className={cx(gameCardRuleClassName, 'h-6 w-0.5')} />;
}

function PickupDropControls({ isTouchDevice }: { isTouchDevice: boolean }) {
    return (
        <div className="flex items-center gap-1.5">
            {isTouchDevice ? (
                <TouchIndicator touchX={0} />
            ) : (
                <MouseIcon active="left" />
            )}
            <ControlsRule />
            <div className={cx(styles.groove, 'h-2 w-7 shrink-0')}>
                <div className={cx(styles.grooveFill, 'h-full w-2/3')} />
            </div>
        </div>
    );
}

function BlockActionsControls({
    isTouchDevice,
    progress,
}: {
    isTouchDevice: boolean;
    progress: number;
}) {
    return (
        <div className="flex items-center gap-1.5">
            {isTouchDevice ? (
                <TouchIndicator touchX={0} />
            ) : (
                <MouseIcon active="left" />
            )}
            <ControlsRule />
            <div
                className="grid shrink-0 grid-cols-2 gap-[3px]"
                style={{
                    opacity: 0.35 + progress * 0.65,
                    transform: `scale(${0.85 + progress * 0.15})`,
                }}
            >
                {blockActionTones.map((tone) => (
                    <div
                        key={tone}
                        className={cx(
                            gameToneClassName,
                            styles.actionDot,
                            'size-2.5',
                        )}
                        data-tone={tone}
                    />
                ))}
            </div>
        </div>
    );
}

function DoubleTapControls({ isTouchDevice }: { isTouchDevice: boolean }) {
    return (
        <div className="flex items-center gap-2">
            {isTouchDevice ? (
                <div className="relative flex h-8 w-14 items-center justify-center">
                    <div className="absolute left-3.5 flex size-4 items-center justify-center">
                        <div
                            className={cx(styles.fingertip, 'size-3')}
                            data-faded="true"
                        />
                    </div>
                    <div className="absolute right-3.5 flex size-5 items-center justify-center">
                        <div
                            className={cx(
                                styles.fingertipRing,
                                'absolute size-full motion-safe:animate-ping',
                            )}
                        />
                        <div className={cx(styles.fingertip, 'size-3.5')} />
                    </div>
                </div>
            ) : (
                <>
                    <MouseIcon active="left" />
                    <span className={gameTagClassName}>x2</span>
                </>
            )}
        </div>
    );
}

export function ControlsVisualization({
    deviceType,
    heading,
    mode = 'edit',
    phase,
}: ControlsVisualizationProps) {
    const isTouchDevice = deviceType !== 'desktop';
    const showEditingControls = mode === 'edit';
    const moveX = Math.sin(phase) * 14;
    const moveY = Math.cos(phase) * 5;
    const zoomProgress = Math.sin(phase * 0.9 + 0.6) * 0.5 + 0.5;
    const rotatePhase = phase * 0.8;
    const pickupProgress = Math.sin(phase * 1.1) * 0.5 + 0.5;
    // Hold, then let go: the block rises a little and its actions pop up.
    const optionsProgress = Math.sin(phase * 1.1 + 1.6) * 0.5 + 0.5;
    const activeRotation: RotateDirection =
        Math.cos(rotatePhase) > 0 ? 'cw' : 'ccw';

    return (
        <div
            className={cx(
                'flex max-h-(--available-height) flex-col p-2',
                gameCardClassName,
                styles.board,
            )}
        >
            <p className="sr-only">
                {getAccessibleDescription(deviceType, mode)}
            </p>
            {heading}
            {/* Rows of three columns (two on phones), so the card stays a
                compact popup of the controls button and never reaches the
                item tray beside the button row on wide screens. */}
            <div
                className={cx(
                    'grid min-h-0 gap-x-1.5 gap-y-3 overflow-x-hidden overflow-y-auto overscroll-contain',
                    showEditingControls
                        ? 'grid-cols-2 sm:grid-cols-3'
                        : 'grid-cols-3',
                )}
                aria-hidden="true"
            >
                <VisualizationSection
                    title="Pomak"
                    label={isTouchDevice ? 'Povuci' : 'Strelice'}
                    cube={<WireframeCube translateX={moveX} />}
                    controls={
                        isTouchDevice ? (
                            <TouchIndicator
                                touchX={moveX * 0.75}
                                touchY={moveY}
                            />
                        ) : (
                            <DesktopMoveControls
                                activeKey={getActivePanKey(phase)}
                            />
                        )
                    }
                />
                <VisualizationSection
                    title="Zumiranje"
                    label={isTouchDevice ? 'Stisni' : 'Kotačić'}
                    cube={<WireframeCube scale={0.78 + zoomProgress * 0.42} />}
                    controls={
                        isTouchDevice ? (
                            <PinchGesture spread={zoomProgress} />
                        ) : (
                            <ScrollWheelIndicator
                                isZoomingIn={zoomProgress > 0.5}
                                progress={zoomProgress}
                            />
                        )
                    }
                />
                <VisualizationSection
                    title="Rotacija vrta"
                    label={isTouchDevice ? 'Tipke' : 'Q / W'}
                    cube={
                        <WireframeCube rotateY={Math.sin(rotatePhase) * 70} />
                    }
                    controls={
                        <RotateControls
                            activeDirection={activeRotation}
                            showKeyHints={!isTouchDevice}
                        />
                    }
                />
                {showEditingControls ? (
                    <>
                        <VisualizationSection
                            title="Pokupi / spusti"
                            label={blockOptionsHelpCopy.pickupGesture}
                            cube={
                                <WireframeCube
                                    translateY={-2 - pickupProgress * 9}
                                    scale={1 + pickupProgress * 0.08}
                                />
                            }
                            controls={
                                <PickupDropControls
                                    isTouchDevice={isTouchDevice}
                                />
                            }
                        />
                        <VisualizationSection
                            title="Okreni blok"
                            label={
                                isTouchDevice
                                    ? 'Dvaput dodirni'
                                    : 'Dvaput klikni'
                            }
                            cube={
                                <WireframeCube
                                    rotateY={Math.sin(phase * 1.35) * 55}
                                />
                            }
                            controls={
                                <DoubleTapControls
                                    isTouchDevice={isTouchDevice}
                                />
                            }
                        />
                        <VisualizationSection
                            title={blockOptionsHelpCopy.optionsLabel}
                            label={blockOptionsHelpCopy.optionsGesture}
                            cube={
                                <WireframeCube
                                    translateY={-2 - optionsProgress * 4}
                                />
                            }
                            controls={
                                <BlockActionsControls
                                    isTouchDevice={isTouchDevice}
                                    progress={optionsProgress}
                                />
                            }
                        />
                    </>
                ) : null}
            </div>
        </div>
    );
}
