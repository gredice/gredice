import { GameRaisedBedIcon as RaisedBedIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { type CSSProperties, useEffect, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useIsLocalHudPreview } from '../localPreview';
import { isRaisedBedAbandoned } from '../raisedBedConstants';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameArrivalSlot,
    gameHoverHopClassName,
    gameMotionIndex,
    gamePopCardClassName,
    gameRiseClassName,
    gameSlideInClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    GameMedallionButton,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { useRemoveRaisedBedCloseupParam } from '../useRaisedBedCloseup';
import { useRaisedBedCloseupParams } from '../useUrlState';
import {
    findRaisedBedByBlockId,
    findRaisedBedByCloseupTarget,
    raisedBedFieldSectionCount,
} from '../utils/raisedBedBlocks';
import { RaisedBed2DPlaceholder } from './raisedBed/RaisedBed2DPlaceholder';
import { RaisedBedField } from './raisedBed/RaisedBedField';
import { RaisedBedFieldSuggestions } from './raisedBed/RaisedBedFieldSuggestions';
import { RaisedBedGreenhouseSuggestion } from './raisedBed/RaisedBedGreenhouseSuggestion';
import { RaisedBedInfo } from './raisedBed/RaisedBedInfo';
import { RaisedBedPhotosModal } from './raisedBed/RaisedBedPhotosModal';
import { RaisedBedSensorInfo } from './raisedBed/RaisedBedSensorInfo';
import { RaisedBedWatering } from './raisedBed/RaisedBedWatering';
import { useSetRaisedBedCloseupFrame } from './raisedBed/raisedBedCloseupFrame';
import {
    raisedBedCloseupDoubleGridHeight,
    raisedBedCloseupGridBlockHeight,
    raisedBedCloseupGridWidth,
} from './raisedBed/raisedBedCloseupLayout';
import { useRaisedBedCloseupLayout } from './raisedBed/useRaisedBedCloseupLayout';
import { SuncokretChatTrigger } from './SuncokretChatTrigger';
import { suncokretContextConversationLabel } from './suncokretChatContext';

/** Space between the title card and the top row of fields. */
const TITLE_GAP = 10;
/** Space between the fields and the quick sowing card beside them. */
const SIDE_PANEL_GAP = 4;
const COMPACT_SIDE_PANEL_GAP = 2;

/**
 * The cream game card of the close-up HUD, in utilities so it can be a pill
 * (`gameCardClassName` fixes its corner radius).
 */
const closeupCardClassName =
    'border-[3px] border-b-[6px] border-tertiary bg-background text-foreground shadow-[0_10px_24px_rgb(42_27_15_/_0.16)]';

/** Quick sowing grows out of the side of the fields it fills. */
const quickSowingMotionStyle: CSSProperties & Record<string, string | number> =
    {
        ...gameMotionIndex(3),
        '--motion-origin': '0 1.5rem',
    };

function centerOffset(offset: number) {
    const operator = offset >= 0 ? '+' : '-';
    return `calc(50% ${operator} ${Math.abs(offset)}px)`;
}

function px(value: number) {
    return `${value}px`;
}

// Keep the title and action bar mounted to measure the camera target. The
// sortable fields and their dialogs can wait for the last frame of the move.
function useCloseupFieldsReady(bedId: number | null, instant: boolean) {
    const cameraReady = useGameState(
        (state) => !state.gameCamera || state.closeupCameraSettled,
    );
    const [openedBedId, setOpenedBedId] = useState<number | null>(null);
    // The bed whose opening waited for a camera move, if any.
    const [movedForBedId, setMovedForBedId] = useState<number | null>(null);

    useEffect(() => {
        if (bedId === null || instant) {
            setOpenedBedId(bedId);
            if (bedId === null) setMovedForBedId(null);
            return;
        }
        if (!cameraReady && openedBedId !== bedId) setMovedForBedId(bedId);
        // A resize can reframe an open bed. Preserve edits and open dialogs.
        if (openedBedId === bedId) return;
        const reveal = () => setOpenedBedId(bedId);
        if (cameraReady) {
            const frame = window.requestAnimationFrame(reveal);
            return () => window.cancelAnimationFrame(frame);
        }
        // An interrupted move might never report a settled frame.
        const fallback = window.setTimeout(reveal, 2_000);
        return () => window.clearTimeout(fallback);
    }, [bedId, cameraReady, instant, openedBedId]);

    return {
        ready: bedId !== null && (instant || openedBedId === bedId),
        /** It opened with no camera move to wait for. */
        withoutMove: instant || movedForBedId !== bedId,
    };
}

export function RaisedBedFieldHud({
    instantTransition = false,
    show2DPlaceholder = false,
}: {
    instantTransition?: boolean;
    show2DPlaceholder?: boolean;
}) {
    const { data: currentGarden } = useCurrentGarden();
    const isSandbox = Boolean(currentGarden?.isSandbox);
    const isLocalHudPreview = useIsLocalHudPreview();
    const showGardenBedDetails = !isSandbox || isLocalHudPreview;
    const { track } = useGameAnalytics();
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [
        {
            gredica,
            'gredica-id': linkedBedId,
            'gredica-kartica': bedTab,
            polje,
        },
        setRaisedBedCloseup,
    ] = useRaisedBedCloseupParams();
    const view = useGameState((state) => state.view);
    const { mutate: removeRaisedBedCloseupParam } =
        useRemoveRaisedBedCloseupParam();
    const closeupBlock = useGameState((state) => state.closeupBlock);
    const openRaisedBed = closeupBlock
        ? findRaisedBedByBlockId(currentGarden, closeupBlock.id)
        : null;
    const showLinkedDiary =
        bedTab === 'diary' &&
        polje === null &&
        currentGarden != null &&
        openRaisedBed !== null &&
        findRaisedBedByCloseupTarget(
            currentGarden.raisedBeds,
            gredica,
            linkedBedId,
        )?.id === openRaisedBed.id;
    const { ready: fieldsReady, withoutMove: openedWithoutMove } =
        useCloseupFieldsReady(
            view === 'closeup' ? (openRaisedBed?.id ?? null) : null,
            instantTransition || polje !== null || showLinkedDiary,
        );
    // Keep the exit available if a garden update removes the selected bed.
    const showCloseup = fieldsReady || (view === 'closeup' && !openRaisedBed);
    // Leaving the close-up clears the bed in the same update. Keep drawing
    // the last one, inert, while the HUD fades out, so the fields, title and
    // bar leave together instead of vanishing under an empty fade.
    const { exiting: leaving } = useGamePresence(showCloseup);
    const [shownRaisedBed, setShownRaisedBed] =
        useState<typeof openRaisedBed>(null);
    if (showCloseup && openRaisedBed && shownRaisedBed !== openRaisedBed) {
        setShownRaisedBed(openRaisedBed);
    }
    const raisedBed = openRaisedBed ?? (leaving ? shownRaisedBed : null);
    const canUseRaisedBedActions = raisedBed
        ? raisedBed.isValid && !isRaisedBedAbandoned(raisedBed.status)
        : false;
    const raisedBedBlockCount =
        currentGarden && raisedBed ? raisedBedFieldSectionCount : 1;
    const isDoubleRaisedBed = raisedBedBlockCount === 2;
    const fullGridHeight = isDoubleRaisedBed
        ? raisedBedCloseupDoubleGridHeight
        : raisedBedCloseupGridBlockHeight;
    const {
        layout,
        titleMaxWidth,
        setHudElement,
        setSafeAreaElement,
        setTitleElement,
        setActionBarElement,
    } = useRaisedBedCloseupLayout({ gridHeight: fullGridHeight });
    const compact = layout?.compact ?? false;
    // Until the HUD is measured, the fields sit 1 px above the centre at
    // full size; the title card stands on their top edge and the quick
    // sowing card starts level with it.
    const fallbackGridTop = -(fullGridHeight / 2) - 1;
    const hudStyles: CSSProperties & Record<string, string> = layout
        ? {
              '--raised-bed-grid-left': px(layout.grid.left),
              '--raised-bed-grid-top': px(layout.grid.top),
              '--raised-bed-grid-size': px(layout.grid.width),
              '--raised-bed-grid-height': px(layout.grid.height),
              '--raised-bed-title-bottom': px(layout.title.bottom),
              '--raised-bed-title-left': px(layout.title.left),
              '--raised-bed-title-max-width':
                  titleMaxWidth === null ? 'none' : px(titleMaxWidth),
              '--raised-bed-side-panel-left': px(
                  layout.grid.left +
                      layout.grid.width +
                      (compact ? COMPACT_SIDE_PANEL_GAP : SIDE_PANEL_GAP),
              ),
              '--raised-bed-field-scale': layout.scale.toString(),
          }
        : {
              '--raised-bed-grid-left': centerOffset(
                  -(raisedBedCloseupGridWidth / 2),
              ),
              '--raised-bed-grid-top': centerOffset(fallbackGridTop),
              '--raised-bed-grid-size': px(raisedBedCloseupGridWidth),
              '--raised-bed-grid-height': px(fullGridHeight),
              '--raised-bed-title-bottom': `max(calc(var(--game-safe-area-top, 0px) + 4.5rem), ${centerOffset(fallbackGridTop - TITLE_GAP)})`,
              '--raised-bed-title-left': centerOffset(
                  -(raisedBedCloseupGridWidth / 2),
              ),
              '--raised-bed-title-max-width': 'none',
              '--raised-bed-side-panel-left': centerOffset(
                  raisedBedCloseupGridWidth / 2 + SIDE_PANEL_GAP,
              ),
              '--raised-bed-field-scale': '1',
          };
    // The close-up camera frames the bed under the fields.
    const setCloseupFrame = useSetRaisedBedCloseupFrame();
    // Only the open bed frames the camera, never the one leaving.
    const hasRaisedBed = Boolean(openRaisedBed);
    const frameScale = layout?.scale;
    const frameOffsetX = layout?.bedOffset.x;
    const frameOffsetY = layout?.bedOffset.y;
    useEffect(() => {
        setCloseupFrame(
            hasRaisedBed &&
                frameScale !== undefined &&
                frameOffsetX !== undefined &&
                frameOffsetY !== undefined
                ? {
                      scale: frameScale,
                      offsetX: frameOffsetX,
                      offsetY: frameOffsetY,
                  }
                : null,
        );
    }, [frameOffsetX, frameOffsetY, frameScale, hasRaisedBed, setCloseupFrame]);
    useEffect(() => () => setCloseupFrame(null), [setCloseupFrame]);
    const closeRaisedBed = () => {
        track('game_raised_bed_closed', {
            garden_id: currentGarden?.id,
            raised_bed_id: raisedBed?.id,
            raised_bed_name: raisedBed?.name,
        });
        removeRaisedBedCloseupParam();
    };
    const showRaisedBedActions = Boolean(
        currentGarden &&
            raisedBed &&
            canUseRaisedBedActions &&
            showGardenBedDetails,
    );
    const suncokretTrigger =
        currentGarden && raisedBed && !isSandbox
            ? (className?: string) => (
                  <SuncokretChatTrigger
                      title="Pitaj Suncokreta o ovoj gredici"
                      className={className}
                      size="md"
                      target={{
                          conversationLabel: suncokretContextConversationLabel({
                              gardenName: currentGarden.name,
                              raisedBedName: raisedBed.name,
                              uiContext: {
                                  surface: 'raised-bed',
                              },
                          }),
                          gardenId: currentGarden.id,
                          positionIndex: null,
                          raisedBedId: raisedBed.id,
                          uiContext: { surface: 'raised-bed' },
                      }}
                  />
              )
            : null;

    return (
        <div
            className={cx(
                'opacity-0 transition-opacity pointer-events-none',
                showCloseup
                    ? 'opacity-100 pointer-events-auto duration-300'
                    : 'duration-[var(--motion-duration-exit)] ease-in',
            )}
            data-raised-bed-closeup-hud={compact ? 'compact' : 'wide'}
            inert={!showCloseup}
            style={hudStyles}
        >
            {/* Measured: the whole HUD, and the HUD inside its safe area. */}
            <div
                aria-hidden
                className="pointer-events-none invisible absolute inset-0"
                ref={setHudElement}
            />
            <div
                aria-hidden
                className="pointer-events-none invisible absolute top-[var(--game-safe-area-top,0px)] right-[var(--game-safe-area-right,0px)] bottom-[var(--game-safe-area-bottom,0px)] left-[var(--game-safe-area-left,0px)]"
                ref={setSafeAreaElement}
            />
            {/*
             * The title card stands on the top edge of the bed; on a short
             * screen it stays below the top of the screen instead. On
             * phones it is a bar in the top row, beside the sunflowers.
             */}
            {/* Measured for size only, so it may slide in from the top. */}
            <div
                className={cx(
                    'absolute z-40 top-[var(--raised-bed-title-bottom)] left-[var(--raised-bed-title-left)] flex max-w-[var(--raised-bed-title-max-width)] -translate-y-full items-center gap-2',
                    showCloseup && gameSlideInClassName,
                    // On phones the title takes the account pill's row. The
                    // pill fades out (150 ms, GameHud `makesWay`) as the
                    // close-up opens; with no camera move to wait for, the
                    // title waits four steps (180 ms) so the two never mix.
                    openedWithoutMove && 'max-md:[--motion-index:4]',
                )}
                data-motion-from="top"
            >
                {compact
                    ? // Suncokret stands in the action bar when there is one.
                      !showRaisedBedActions && suncokretTrigger?.()
                    : suncokretTrigger?.(
                          'absolute top-1/2 right-full mr-2 -translate-y-1/2',
                      )}
                <div
                    className={cx(
                        closeupCardClassName,
                        'group/title relative flex min-w-0 max-w-72 items-center gap-1.5 rounded-full p-1 md:max-w-[360px]',
                    )}
                    data-raised-bed-title-cluster
                    ref={setTitleElement}
                >
                    {currentGarden && raisedBed && (
                        <div className="flex min-w-0 flex-1 items-center">
                            {showGardenBedDetails && (
                                <RaisedBedPhotosModal
                                    gardenId={currentGarden.id}
                                    raisedBedId={raisedBed.id}
                                    subjectName={raisedBed.name}
                                    triggerPlacement="hud"
                                    hideWhenEmpty={!isLocalHudPreview}
                                    className="rounded-full ring-2 ring-[#7bd03a] !shadow-none focus-visible:!ring-2 focus-visible:!ring-[#4c9a1d] focus-visible:!ring-offset-2"
                                />
                            )}
                            <GameModal
                                open={isInfoOpen || showLinkedDiary}
                                onOpenChange={(open) => {
                                    if (open) {
                                        track('game_raised_bed_info_opened', {
                                            garden_id: currentGarden.id,
                                            raised_bed_id: raisedBed.id,
                                            raised_bed_name: raisedBed.name,
                                        });
                                    }
                                    setIsInfoOpen(open);
                                    if (!open && showLinkedDiary) {
                                        void setRaisedBedCloseup({
                                            'gredica-kartica': null,
                                        });
                                    }
                                }}
                                title="Informacije o gredici"
                                modal={false}
                                className="overflow-x-hidden md:max-w-4xl"
                                trigger={
                                    <button
                                        type="button"
                                        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full pr-2 text-left text-inherit transition-colors hover:bg-tertiary/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#4c9a1d] focus-visible:ring-offset-2"
                                        data-raised-bed-details-trigger
                                    >
                                        {/* The new photo button occupies this same 44 px
                                            slot. Keep the name still and the medallion
                                            visible until the image itself has loaded. */}
                                        <span
                                            className="pointer-events-none grid size-11 shrink-0 place-items-center transition-opacity duration-[var(--motion-duration-enter)] ease-[var(--motion-ease-out)] group-has-[[data-raised-bed-photo-trigger=hud]]/title:-ml-11 group-has-[[data-raised-bed-photo-ready]]/title:opacity-0"
                                            data-raised-bed-title-medallion
                                        >
                                            <GameMedallion
                                                size="sm"
                                                tone="grass"
                                            >
                                                <RaisedBedIcon
                                                    physicalId={
                                                        raisedBed.physicalId
                                                    }
                                                    className="size-6"
                                                />
                                            </GameMedallion>
                                        </span>
                                        <span className="min-w-0 truncate text-base font-extrabold leading-5">
                                            {/* The medallion is decorative, so its label lives here. */}
                                            <span className="sr-only">
                                                Podignuta gredica{' '}
                                            </span>
                                            {raisedBed.name}
                                        </span>
                                        <Navigate
                                            aria-hidden
                                            className="size-4 shrink-0 opacity-70"
                                        />
                                    </button>
                                }
                            >
                                <RaisedBedInfo
                                    key={
                                        showLinkedDiary
                                            ? 'linked-diary'
                                            : raisedBed.id
                                    }
                                    gardenId={currentGarden.id}
                                    raisedBed={raisedBed}
                                />
                            </GameModal>
                        </div>
                    )}
                    <GameMedallionButton
                        icon={
                            <Image
                                alt=""
                                className={gameHoverHopClassName}
                                draggable={false}
                                height={36}
                                src={blockOptionsArtSrc.confirm}
                                unoptimized
                                width={36}
                            />
                        }
                        label="Završi uređivanje"
                        onClick={closeRaisedBed}
                        size="md"
                        tone="grass"
                    />
                </div>
            </div>
            <div
                data-raised-bed-field-grid
                className="absolute z-0 top-[var(--raised-bed-grid-top)] left-[var(--raised-bed-grid-left)] w-[var(--raised-bed-grid-size)] h-[var(--raised-bed-grid-height)]"
            >
                {(fieldsReady || leaving) && currentGarden && raisedBed ? (
                    <>
                        {show2DPlaceholder ? <RaisedBed2DPlaceholder /> : null}
                        <div className="relative z-10 size-full">
                            {/* Keyed, so a bed opened while the last one
                                is still leaving starts clean instead of
                                inheriting its pending moves. */}
                            <RaisedBedField
                                gardenId={currentGarden.id}
                                key={`${currentGarden.id}:${raisedBed.id}`}
                                raisedBedId={raisedBed.id}
                            />
                        </div>
                    </>
                ) : null}
            </div>
            {currentGarden && raisedBed && showRaisedBedActions && (
                <>
                    {/* Quick sowing stays beside the fields it fills. */}
                    <div
                        className={cx(
                            'absolute z-40 top-[var(--raised-bed-grid-top)] left-[var(--raised-bed-side-panel-left)]',
                            showCloseup && gamePopCardClassName,
                        )}
                        style={quickSowingMotionStyle}
                    >
                        <RaisedBedFieldSuggestions
                            active={!leaving}
                            gardenId={currentGarden.id}
                            raisedBedId={raisedBed.id}
                        />
                    </div>
                    {/*
                     * The bed's actions in a cream bar along the bottom. On
                     * phones it hugs the bottom edge as a pill of round
                     * buttons, and wraps instead of running off the screen;
                     * its corners stay concentric with the buttons when it
                     * does.
                     */}
                    <div
                        className={cx(
                            closeupCardClassName,
                            'absolute z-40 flex items-center gap-2 p-2',
                            // Measured, so it rises without scaling, after
                            // the title; it drops away as the HUD fades.
                            showCloseup && gameRiseClassName,
                            leaving &&
                                'motion-safe:translate-y-2 motion-safe:transition-[translate] motion-safe:duration-[var(--motion-duration-exit)] motion-safe:ease-in',
                            compact
                                ? 'right-[calc(var(--game-safe-area-right,0px)+0.5rem)] bottom-[calc(var(--game-safe-area-bottom,0px)+0.5rem)] left-[calc(var(--game-safe-area-left,0px)+0.5rem)] mx-auto w-fit flex-wrap justify-center rounded-[2.125rem]'
                                : 'bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] left-1/2 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-[1.375rem]',
                        )}
                        data-raised-bed-action-bar
                        ref={setActionBarElement}
                        style={gameMotionIndex(2)}
                    >
                        <RaisedBedWatering
                            gardenId={currentGarden.id}
                            raisedBedId={raisedBed.id}
                        />
                        <GameArrivalSlot>
                            <RaisedBedGreenhouseSuggestion
                                gardenId={currentGarden.id}
                                raisedBedId={raisedBed.id}
                            />
                        </GameArrivalSlot>
                        <GameArrivalSlot>
                            <RaisedBedSensorInfo
                                gardenId={currentGarden.id}
                                raisedBedId={raisedBed.id}
                            />
                        </GameArrivalSlot>
                        {compact && suncokretTrigger?.()}
                    </div>
                </>
            )}
        </div>
    );
}
