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
import type { DeviceType } from './types';
import { VisualizationSection } from './VisualizationSection';
import { WireframeCube } from './WireframeCube';

export type ControlsVisualizationProps = {
    deviceType: DeviceType;
    /** A row above the help columns, inside the card. */
    heading?: ReactNode;
    mode?: 'edit' | 'view';
    /**
     * Plays the demonstration: three rounds as the card opens, then it
     * rests where it started. It never plays under reduced motion.
     */
    playing?: boolean;
    /** Holds the demonstration where it is, while the garden is paused. */
    paused?: boolean;
};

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

function BlockActionsControls({ isTouchDevice }: { isTouchDevice: boolean }) {
    return (
        <div className="flex items-center gap-1.5">
            {isTouchDevice ? (
                <TouchIndicator touchX={0} />
            ) : (
                <MouseIcon active="left" />
            )}
            <ControlsRule />
            <div
                className={cx(
                    styles.actionDots,
                    'grid shrink-0 grid-cols-2 gap-[3px]',
                )}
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
                                'absolute size-full',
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

/**
 * The controls help: one column per action, each a block standing in a
 * socket that does what the input pieces under it show. The
 * demonstration is a CSS animation of the card (`--controls-phase`), so
 * nothing re-renders while it plays.
 */
export function ControlsVisualization({
    deviceType,
    heading,
    mode = 'edit',
    paused = false,
    playing = true,
}: ControlsVisualizationProps) {
    const isTouchDevice = deviceType !== 'desktop';
    const showEditingControls = mode === 'edit';

    return (
        <div
            className={cx(
                'flex max-h-(--available-height) flex-col p-2',
                gameCardClassName,
                styles.board,
            )}
            data-controls-demo={
                playing ? (paused ? 'paused' : 'playing') : undefined
            }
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
                    cube={<WireframeCube demo="pan" />}
                    controls={
                        isTouchDevice ? (
                            <TouchIndicator demo="pan" />
                        ) : (
                            <DesktopMoveControls demo="pan" />
                        )
                    }
                />
                <VisualizationSection
                    title="Zumiranje"
                    label={isTouchDevice ? 'Stisni' : 'Kotačić'}
                    cube={<WireframeCube demo="zoom" />}
                    controls={
                        isTouchDevice ? (
                            <PinchGesture demo="zoom" />
                        ) : (
                            <ScrollWheelIndicator demo="zoom" />
                        )
                    }
                />
                <VisualizationSection
                    title="Rotacija vrta"
                    label={isTouchDevice ? 'Tipke' : 'Q / W'}
                    cube={<WireframeCube demo="rotate" />}
                    controls={
                        <RotateControls
                            demo="rotate"
                            showKeyHints={!isTouchDevice}
                        />
                    }
                />
                {showEditingControls ? (
                    <>
                        <VisualizationSection
                            title="Pokupi / spusti"
                            label={blockOptionsHelpCopy.pickupGesture}
                            cube={<WireframeCube demo="pickup" />}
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
                            cube={<WireframeCube demo="turn" />}
                            controls={
                                <DoubleTapControls
                                    isTouchDevice={isTouchDevice}
                                />
                            }
                        />
                        <VisualizationSection
                            title={blockOptionsHelpCopy.optionsLabel}
                            label={blockOptionsHelpCopy.optionsGesture}
                            cube={<WireframeCube demo="options" />}
                            controls={
                                <BlockActionsControls
                                    isTouchDevice={isTouchDevice}
                                />
                            }
                        />
                    </>
                ) : null}
            </div>
        </div>
    );
}
