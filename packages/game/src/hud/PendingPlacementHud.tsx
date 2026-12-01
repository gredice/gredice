'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useCallback, useEffect, useRef } from 'react';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import { canRotatePlacedBlock } from '../controls/blockRotation';
import { usePendingHudPlacementPreview } from '../controls/usePendingHudPlacementPreview';
import { useBlockPlace } from '../hooks/useBlockPlace';
import { useBlockRotate } from '../hooks/useBlockRotate';
import {
    useCurrentGarden,
    useIsSandboxGarden,
} from '../hooks/useCurrentGarden';
import {
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { RotateArrowIcon } from './components/RotateArrowIcon';
import {
    getHudEntityPriceText,
    useHudEntityPlacementState,
} from './hudEntityPlacementState';
import {
    getPendingHudPlacementSavedRotation,
    usePendingHudPlacementStore,
} from './pendingHudPlacement';
import { pendingHudPlacementCopy } from './pendingHudPlacementCopy';

const cardEntranceClassName =
    'animate-in fade-in-0 duration-200 ease-out motion-safe:slide-in-from-bottom-3';

/**
 * The bars of tap-then-confirm placement on phones ("Dodirni pa potvrdi"),
 * in place of the item dock while a tapped item waits in the garden:
 *
 * - a hint card: "Povuci <item> ili dodirni mjesto", or why it cannot go
 *   where it stands;
 * - a confirm card: Odustani, turn left, turn right and "Postavi · <price>".
 *
 * "Postavi" buys and places the item with the one purchase request a drag
 * sends, then saves the chosen turn with the rotate call (the purchase does
 * not take a rotation). It is disabled where the garden shows the spot as
 * blocked. Odustani and Escape drop the item without buying anything.
 *
 * Keep it mounted with the tray: it owns the purchase, which goes on after
 * the bars close.
 */
export function PendingPlacementHud() {
    const pendingStore = usePendingHudPlacementStore();
    const { availability, canConfirm, isSpotBlocked, placement } =
        usePendingHudPlacementPreview();
    const entityPlacement = useHudEntityPlacementState(
        placement?.blockName ?? '',
    );
    const isSandbox = useIsSandboxGarden();
    const { data: garden } = useCurrentGarden();
    const view = useGameState((state) => state.view);
    const { mutateAsync: placeBlock } = useBlockPlace();
    const { mutate: rotateBlock } = useBlockRotate();
    const active = placement !== null;
    const gardenId = garden?.id;
    const gardenIdRef = useRef(gardenId);

    const cancel = useCallback(
        () => pendingStore.getState().cancel(),
        [pendingStore],
    );

    useEffect(() => {
        if (!active) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) {
                return;
            }

            event.preventDefault();
            cancel();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [active, cancel]);

    // The item waits in one garden's overview; a closeup or another garden
    // drops it, and so does a HUD that goes away.
    useEffect(() => {
        if (view === 'closeup') {
            cancel();
        }
    }, [cancel, view]);
    useEffect(() => {
        if (gardenIdRef.current !== gardenId) {
            gardenIdRef.current = gardenId;
            cancel();
        }
    }, [cancel, gardenId]);
    useEffect(() => cancel, [cancel]);

    if (!placement || !entityPlacement) {
        return null;
    }

    const { block } = entityPlacement;
    const label = block.information.label;
    const rotatable = canRotatePlacedBlock(placement.blockName);
    const hint = !availability?.canPlace
        ? (availability?.insufficientSunflowersMessage ??
          availability?.availabilityMessage ??
          pendingHudPlacementCopy.blocked)
        : isSpotBlocked
          ? pendingHudPlacementCopy.blocked
          : pendingHudPlacementCopy.hint(label);
    const priceText = getHudEntityPriceText(
        entityPlacement.availability,
        isSandbox,
    );

    const confirm = () => {
        if (!canConfirm) {
            return;
        }

        const taken = pendingStore.getState().take();
        if (!taken) {
            return;
        }

        const rotation = rotatable
            ? getPendingHudPlacementSavedRotation(taken.rotation)
            : 0;
        placeBlock({
            blockName: taken.blockName,
            position: { x: taken.cell.x, y: taken.cell.z },
            variant: taken.variant,
        })
            .then((placed) => {
                if (rotation !== 0) {
                    rotateBlock({ blockId: placed.id, rotation });
                }
            })
            .catch(() => {
                // useBlockPlace already took the optimistic item back out.
            });
    };

    return (
        <div
            className="pointer-events-auto mx-3 mb-3 flex min-w-0 flex-1 flex-col gap-2 md:mx-auto md:mb-4 md:w-[26rem] md:flex-none xl:mb-5"
            data-items-hud-surface="true"
            data-pending-placement-hud
        >
            <p
                aria-atomic="true"
                aria-live="polite"
                className={cx(
                    gameCardClassName,
                    cardEntranceClassName,
                    'flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm font-bold leading-5',
                )}
                data-pending-placement-hint={
                    isSpotBlocked || !availability?.canPlace
                        ? 'blocked'
                        : 'ready'
                }
            >
                <GameMedallion
                    size="sm"
                    tone={
                        isSpotBlocked || !availability?.canPlace
                            ? 'ripe'
                            : 'carrot'
                    }
                >
                    <BlockImage
                        alt=""
                        blockName={placement.blockName}
                        draggable={false}
                        height={32}
                        width={32}
                    />
                </GameMedallion>
                <span className="min-w-0 flex-1">{hint}</span>
            </p>
            <fieldset
                aria-label={pendingHudPlacementCopy.region}
                className={cx(
                    gameCardClassName,
                    cardEntranceClassName,
                    'm-0 flex min-w-0 items-center gap-2 p-2',
                )}
            >
                <GameMedallionButton
                    data-pending-placement-action="cancel"
                    icon={
                        <Image
                            alt=""
                            draggable={false}
                            height={40}
                            src={blockOptionsArtSrc.cancel}
                            unoptimized
                            width={40}
                        />
                    }
                    label={pendingHudPlacementCopy.cancel}
                    onClick={cancel}
                />
                <GameMedallionButton
                    data-pending-placement-action="rotate-left"
                    disabled={!rotatable}
                    icon={<RotateArrowIcon direction="left" />}
                    label={pendingHudPlacementCopy.rotateLeft}
                    onClick={() => pendingStore.getState().rotate('left')}
                    tone="water"
                />
                <GameMedallionButton
                    data-pending-placement-action="rotate-right"
                    disabled={!rotatable}
                    icon={<RotateArrowIcon direction="right" />}
                    label={pendingHudPlacementCopy.rotateRight}
                    onClick={() => pendingStore.getState().rotate('right')}
                    tone="water"
                />
                <GameCandyButton
                    className="min-w-0 flex-1"
                    data-pending-placement-action="confirm"
                    data-pending-placement-rotation={getPendingHudPlacementSavedRotation(
                        placement.rotation,
                    )}
                    disabled={!canConfirm}
                    endDecorator={
                        <span
                            className={cx(
                                gameChipClassName,
                                'inline-flex items-center gap-0.5 px-1.5 py-px text-xs leading-4',
                            )}
                        >
                            <SunflowerText>{priceText}</SunflowerText>
                        </span>
                    }
                    onClick={confirm}
                    tone="grass"
                >
                    <span>{pendingHudPlacementCopy.confirm}</span>
                    <span aria-hidden="true">·</span>
                </GameCandyButton>
            </fieldset>
        </div>
    );
}
