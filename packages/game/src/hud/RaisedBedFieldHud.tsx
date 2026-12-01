import { GameRaisedBedIcon as RaisedBedIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { type CSSProperties, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import {
    useCurrentGarden,
    useIsSandboxGarden,
} from '../hooks/useCurrentGarden';
import { useIsLocalHudPreview } from '../localPreview';
import { isRaisedBedAbandoned } from '../raisedBedConstants';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameMedallion,
    GameMedallionButton,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { useRemoveRaisedBedCloseupParam } from '../useRaisedBedCloseup';
import {
    findRaisedBedByBlockId,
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
import { SuncokretChatTrigger } from './SuncokretChatTrigger';
import { suncokretContextConversationLabel } from './suncokretChatContext';

const GRID_SIZE = 240;
const GRID_HEIGHT_ADDITIONAL = 30;
/** Space between the title card and the top row of fields. */
const TITLE_GAP = 10;
const SIDE_PANEL_MD_LEFT_OFFSET = GRID_SIZE / 2 + 4;
const MOBILE_SIDE_PANEL_LEFT_OFFSET = GRID_SIZE / 2 + 2;

/**
 * The cream game card of the close-up HUD, in utilities so it can be a pill
 * (`gameCardClassName` fixes its corner radius).
 */
const closeupCardClassName =
    'border-[3px] border-b-[6px] border-tertiary bg-background text-foreground shadow-[0_10px_24px_rgb(42_27_15_/_0.16)]';

function centerOffset(offset: number) {
    const operator = offset >= 0 ? '+' : '-';
    return `calc(50% ${operator} ${Math.abs(offset)}px)`;
}

export function RaisedBedFieldHud({
    instantTransition = false,
    show2DPlaceholder = false,
}: {
    instantTransition?: boolean;
    show2DPlaceholder?: boolean;
}) {
    const { data: currentGarden } = useCurrentGarden();
    const isSandbox = useIsSandboxGarden();
    const isLocalHudPreview = useIsLocalHudPreview();
    const showGardenBedDetails = !isSandbox || isLocalHudPreview;
    const { track } = useGameAnalytics();
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const view = useGameState((state) => state.view);
    const { mutate: removeRaisedBedCloseupParam } =
        useRemoveRaisedBedCloseupParam();
    const closeupBlock = useGameState((state) => state.closeupBlock);
    const raisedBed = closeupBlock
        ? findRaisedBedByBlockId(currentGarden, closeupBlock.id)
        : null;
    const canUseRaisedBedActions = raisedBed
        ? raisedBed.isValid && !isRaisedBedAbandoned(raisedBed.status)
        : false;
    const raisedBedBlockCount =
        currentGarden && raisedBed ? raisedBedFieldSectionCount : 1;
    const isDoubleRaisedBed = raisedBedBlockCount === 2;
    const gridHeight = isDoubleRaisedBed
        ? GRID_SIZE * 2 + GRID_HEIGHT_ADDITIONAL
        : GRID_SIZE;
    // The grid sits 1 px above the centre; the title card stands on its top
    // edge and the quick sowing card starts level with it.
    const gridTop = -(gridHeight / 2) - 1;
    const hudStyles: CSSProperties & Record<string, string> = {
        '--raised-bed-side-panel-left': `${SIDE_PANEL_MD_LEFT_OFFSET}px`,
        '--raised-bed-grid-top': centerOffset(gridTop),
        '--raised-bed-title-bottom': centerOffset(gridTop - TITLE_GAP),
        '--raised-bed-title-left': centerOffset(-(GRID_SIZE / 2)),
        '--raised-bed-side-panel-left-mobile': centerOffset(
            MOBILE_SIDE_PANEL_LEFT_OFFSET,
        ),
        '--raised-bed-grid-size': `${GRID_SIZE}px`,
        '--raised-bed-grid-height': `${gridHeight}px`,
    };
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

    return (
        <div
            className={cx(
                'opacity-0 transition-opacity pointer-events-none duration-300',
                view === 'closeup' &&
                    cx(
                        'opacity-100 pointer-events-auto',
                        !instantTransition && '[transition-delay:950ms]',
                    ),
            )}
            style={hudStyles}
        >
            {/*
             * The title card stands on the top edge of the bed; on a short
             * screen it stays below the top of the screen instead.
             */}
            <div className="absolute z-40 top-[max(calc(var(--game-safe-area-top,0px)+4.5rem),var(--raised-bed-title-bottom))] left-[var(--raised-bed-title-left)] -translate-y-full">
                {currentGarden && raisedBed && !isSandbox && (
                    <SuncokretChatTrigger
                        title="Pitaj Suncokreta o ovoj gredici"
                        className="absolute top-1/2 right-full mr-2 -translate-y-1/2"
                        size="md"
                        target={{
                            conversationLabel:
                                suncokretContextConversationLabel({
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
                )}
                <div
                    className={cx(
                        closeupCardClassName,
                        'group/title relative flex max-w-72 items-center gap-1.5 rounded-full p-1 md:max-w-[360px]',
                    )}
                    data-raised-bed-title-cluster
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
                                open={isInfoOpen}
                                onOpenChange={(open) => {
                                    if (open) {
                                        track('game_raised_bed_info_opened', {
                                            garden_id: currentGarden.id,
                                            raised_bed_id: raisedBed.id,
                                            raised_bed_name: raisedBed.name,
                                        });
                                    }
                                    setIsInfoOpen(open);
                                }}
                                title="Informacije o gredici"
                                modal={false}
                                className="overflow-x-hidden md:max-w-4xl"
                                trigger={
                                    <button
                                        type="button"
                                        className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full pr-2 pl-0.5 text-left text-inherit transition-colors hover:bg-tertiary/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#4c9a1d] focus-visible:ring-offset-2 group-has-[[data-raised-bed-photo-trigger=hud]]/title:pl-2.5"
                                        data-raised-bed-details-trigger
                                    >
                                        {/* A photo of the bed stands in for its medallion. */}
                                        <span className="flex shrink-0 group-has-[[data-raised-bed-photo-trigger=hud]]/title:hidden">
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
                className="absolute z-0 top-[calc(50%-1px)] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[var(--raised-bed-grid-size)] h-[var(--raised-bed-grid-height)]"
            >
                {view === 'closeup' && currentGarden && raisedBed ? (
                    <>
                        {show2DPlaceholder ? <RaisedBed2DPlaceholder /> : null}
                        <div className="relative z-10 size-full">
                            <RaisedBedField
                                gardenId={currentGarden.id}
                                raisedBedId={raisedBed.id}
                            />
                        </div>
                    </>
                ) : null}
            </div>
            {currentGarden && raisedBed && showRaisedBedActions && (
                <>
                    {/* Quick sowing stays beside the fields it fills. */}
                    <div className="absolute z-40 top-[var(--raised-bed-grid-top)] left-[var(--raised-bed-side-panel-left-mobile)] md:left-[calc(50%+var(--raised-bed-side-panel-left))]">
                        <RaisedBedFieldSuggestions
                            gardenId={currentGarden.id}
                            raisedBedId={raisedBed.id}
                        />
                    </div>
                    {/* The bed's actions in a cream bar along the bottom. */}
                    <div
                        className={cx(
                            closeupCardClassName,
                            'absolute z-40 bottom-[calc(var(--game-safe-area-bottom,0px)+1rem)] left-1/2 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-[1.375rem] p-2',
                        )}
                        data-raised-bed-action-bar
                    >
                        <RaisedBedWatering
                            gardenId={currentGarden.id}
                            raisedBedId={raisedBed.id}
                        />
                        <div className="flex shrink-0 empty:hidden">
                            <RaisedBedGreenhouseSuggestion
                                gardenId={currentGarden.id}
                                raisedBedId={raisedBed.id}
                            />
                        </div>
                        <div className="flex shrink-0 empty:hidden">
                            <RaisedBedSensorInfo
                                gardenId={currentGarden.id}
                                raisedBedId={raisedBed.id}
                            />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
