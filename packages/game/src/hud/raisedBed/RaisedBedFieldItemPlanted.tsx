import {
    getActivePlantCycleStatusChanges,
    hasConfirmedPlanting,
    plantFieldStatusLabel,
    userAllowedPlantStatusTransitions,
} from '@gredice/js/plants';
import {
    GamePlantStatusIcon,
    GameHistoryIcon as History,
    GameSeedlingIcon as Sprout,
} from '@gredice/ui/GameIcons';
import {
    Check,
    ExternalLink,
    Home,
    MoreHorizontal,
    Warning,
} from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { ScrollArea } from '@gredice/ui/ScrollArea';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsContent } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import type { CurrentGarden } from '../../hooks/useCurrentGarden';
import { useLiveTime } from '../../hooks/useLiveTime';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { KnownPages } from '../../knownPages';
import { GameModal } from '../../shared-ui/game-modal';
import { gameFadeOutClassName } from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import type { RaisedBedFieldTabValue } from '../../useUrlState';
import {
    findRaisedBedFieldWithPlant,
    findRaisedBedOccupiedField,
    getRaisedBedFieldActivePlantIdentity,
    type RaisedBedFieldPlantHistoryEntry,
} from '../../utils/raisedBedFields';
import { SuncokretChatTrigger } from '../SuncokretChatTrigger';
import { suncokretContextConversationLabel } from '../suncokretChatContext';
import type { AdvancedSowingGardenPlantingVisual } from './advancedSowingGardenVisuals';
import { GreenhouseSeedlingPlantVisual } from './GreenhouseSeedlingPlantVisual';
import { GreenhouseSeedlingProgress } from './GreenhouseSeedlingProgress';
import { GreenhouseSeedlingTransplantAction } from './GreenhouseSeedlingTransplantAction';
import {
    isGreenhouseSeedlingField,
    useGreenhouseSeedlingProgressData,
} from './greenhouseSeedlings';
import { getPlantLifecycleProgressData } from './PlantLifecycleProgress';
import {
    getRaisedBedFieldPlantingState,
    plantLifecycleMilestones,
    raisedBedFieldPlantingLabels,
} from './plantLifecycleMilestones';
import { RaisedBedAdvancedSowingPlantingDetails } from './RaisedBedAdvancedSowingPlantingDetails';
import {
    RaisedBedDetailsTabsList,
    raisedBedTabPanelClassName,
} from './RaisedBedDetailsTabsList';
import { RaisedBedFieldIconStack } from './RaisedBedFieldIconStack';
import {
    RaisedBedFieldGrowthBar,
    RaisedBedFieldItemButton,
    RaisedBedFieldPlantingLabel,
    RaisedBedFieldReadyPill,
    raisedBedFieldArtClassName,
    raisedBedFieldBadgeArtClassName,
    raisedBedFieldBadgeAvatarClassName,
    raisedBedFieldBadgeClassName,
    raisedBedFieldBadgeGlyphClassName,
    raisedBedFieldCreamBadgeClassName,
} from './RaisedBedFieldItemButton';
import { RaisedBedFieldLifecycleTab } from './RaisedBedFieldLifecycleTab';
import { RaisedBedFieldOperationsTab } from './RaisedBedFieldOperationsTab';
import { RaisedBedFieldPlantHistoryModal } from './RaisedBedFieldPlantHistoryModal';
import { RaisedBedFieldStatusChange } from './RaisedBedFieldStatusChange';
import { RaisedBedOperationHistoryList } from './RaisedBedOperationHistoryList';
import { RaisedBedPhotosModal } from './RaisedBedPhotosModal';
import {
    type RaisedBedPlantTab,
    RaisedBedPlantTabsList,
} from './RaisedBedPlantTabsList';
import { RecommendationsCard } from './RecommendationsCard';
import { raisedBedFieldGrowthProgress } from './raisedBedFieldGrowth';
import {
    parseScheduledSowingDateValue,
    ScheduledSowingDateBadge,
} from './ScheduledSowingDateBadge';
import { SelectedPlantingDiary } from './SelectedPlantingDiary';
import { SelectedPlantingOperations } from './SelectedPlantingOperations';
import { selectedPlantingField } from './selectedPlantingField';

type RaisedBedFieldBadge = {
    /** Names the badge for styling and tests. */
    kind: 'greenhouse' | 'harvested' | 'historical' | 'ready';
    icon: ReactNode;
    tone: 'cream' | 'grass' | 'sunflower';
};

export function RaisedBedFieldItemPlanted({
    raisedBed,
    gardenId,
    raisedBedId,
    positionIndex,
    fieldOverride: providedFieldOverride,
    selectedPlanting,
    interactionDisabled = false,
    onOpenChange,
    open: openProp,
    requestedTab,
    plantHistory = [],
    plantHistoryLeaving = false,
    plantTabs,
    isHistorical = false,
    leaving = false,
    triggerOverride,
    triggerVariant = 'field',
}: {
    raisedBed: CurrentGarden['raisedBeds'][number];
    gardenId: number;
    raisedBedId: number;
    positionIndex: number;
    fieldOverride?: RaisedBedFieldPlantHistoryEntry;
    selectedPlanting?: AdvancedSowingGardenPlantingVisual;
    interactionDisabled?: boolean;
    onOpenChange?: (open: boolean) => void;
    open?: boolean;
    requestedTab?: RaisedBedFieldTabValue;
    plantHistory?: RaisedBedFieldPlantHistoryEntry[];
    /** The earlier plants layer was turned off: their badges fade out. */
    plantHistoryLeaving?: boolean;
    plantTabs?: {
        items: readonly RaisedBedPlantTab[];
        onValueChange: (value: string) => void;
        value: string;
    };
    isHistorical?: boolean;
    /** An avatar whose layer was turned off: it fades out, inert. */
    leaving?: boolean;
    triggerOverride?: ReactElement | null;
    triggerVariant?: 'field' | 'avatar';
}) {
    const { track } = useGameAnalytics();
    const fieldOverride = selectedPlanting
        ? selectedPlantingField(selectedPlanting, positionIndex)
        : providedFieldOverride;
    const field =
        fieldOverride ??
        (isHistorical
            ? findRaisedBedFieldWithPlant(raisedBed?.fields, positionIndex)
            : findRaisedBedOccupiedField(raisedBed?.fields, positionIndex));
    const plantSortId = field?.plantSortId;
    const { data: plantSort, isLoading: isPlantSortLoading } =
        usePlantSort(plantSortId);
    const now = useLiveTime();
    const plantAttributes = plantSort?.information.plant.attributes;
    const lifecycleData = getPlantLifecycleProgressData({
        field: plantSort ? field : null,
        now,
        plantAttributes,
    });
    const {
        germinationValue,
        germinationPercentage,
        growthValue,
        growthPercentage,
        harvestValue,
        harvestPercentage,
    } = lifecycleData;
    const greenhouseSeedlingLifecycleData = useGreenhouseSeedlingProgressData(
        field,
        plantAttributes,
    );
    const isGreenhouseSeedling =
        !isHistorical && isGreenhouseSeedlingField(field);
    const isHarvested = field?.plantHarvestedDate;
    const [internalOpen, setInternalOpen] = useState(false);
    const [activeTab, setActiveTab] =
        useState<RaisedBedFieldTabValue>('lifecycle');
    const chatUiContext = {
        surface: 'plant-details' as const,
        tab: activeTab,
    };
    const isOpenControlled = openProp !== undefined;
    const open = openProp ?? internalOpen;

    useEffect(() => {
        if (open && requestedTab) {
            setActiveTab(requestedTab);
        }
    }, [open, requestedTab]);

    if (!field?.plantSortId) {
        console.error(
            `Field not found for raised bed ${raisedBedId} at position index ${positionIndex}`,
            raisedBed.fields,
        );
        return null;
    }

    // Loading state
    const isLoading = Boolean(plantSortId) && isPlantSortLoading;
    if (isLoading) {
        if (triggerOverride !== undefined) {
            return triggerOverride;
        }

        if (triggerVariant === 'avatar') {
            return null;
        }

        return (
            <RaisedBedFieldItemButton
                isLoading={true}
                positionIndex={positionIndex}
            />
        );
    }

    // Error state (plant sort unknown)
    if (!plantSort) {
        if (triggerOverride !== undefined) {
            return triggerOverride;
        }

        if (triggerVariant === 'avatar') {
            return null;
        }

        return (
            <RaisedBedFieldItemButton
                appearance="planted"
                positionIndex={positionIndex}
            >
                <Warning className="size-8" />
            </RaisedBedFieldItemButton>
        );
    }

    // The growth bar fills through the stages the field's progress ring
    // drew: germination, growth and harvest (germination and seedling for a
    // greenhouse seedling), each weighted by its share of the lifecycle.
    const isGrowthStopped = Boolean(field.toBeRemoved || field.plantDeadDate);
    const growthProgress = raisedBedFieldGrowthProgress(
        isGreenhouseSeedling
            ? [
                  {
                      percentage:
                          greenhouseSeedlingLifecycleData.germinationPercentage,
                      value: greenhouseSeedlingLifecycleData.germinationValue,
                  },
                  {
                      percentage:
                          greenhouseSeedlingLifecycleData.seedlingPercentage,
                      value: greenhouseSeedlingLifecycleData.seedlingValue,
                  },
              ]
            : [
                  {
                      percentage: germinationPercentage,
                      value: germinationValue,
                  },
                  { percentage: growthPercentage, value: growthValue },
                  { percentage: harvestPercentage, value: harvestValue },
              ],
    );
    const growthStoppedLabel = field.plantDeadDate
        ? 'Biljka je uginula'
        : field.toBeRemoved
          ? 'Biljka čeka uklanjanje'
          : undefined;
    const { sowed } = plantLifecycleMilestones(field);
    const plantingState = isHistorical
        ? null
        : getRaisedBedFieldPlantingState(field);
    const isReadyToHarvest =
        !isHistorical &&
        !isGreenhouseSeedling &&
        !isGrowthStopped &&
        !plantingState &&
        Boolean(harvestValue) &&
        !isHarvested;
    const showGrowthBar =
        !isReadyToHarvest && !plantingState && (isGrowthStopped || sowed);

    const plantDetailsUrl = KnownPages.GredicePlantSort(
        plantSort.information.plant.information?.name ??
            plantSort.information.name,
        plantSort.information.name,
    );
    const title = `${isHistorical ? 'Prethodna biljka' : 'Biljka'} "${plantSort.information.name}"`;
    const modalTitle = isGreenhouseSeedling
        ? `Sadnica u stakleniku "${plantSort.information.name}"`
        : title;
    const openPlantDetails = () => {
        track('game_planted_item_opened', {
            active_tab: activeTab,
            is_historical: isHistorical,
            plant_sort_id: plantSort.id,
            position_index: positionIndex,
            raised_bed_id: raisedBedId,
        });
        if (!isOpenControlled) {
            setInternalOpen(true);
        }
        onOpenChange?.(true);
    };
    const fieldBadge: RaisedBedFieldBadge | null = isHistorical
        ? {
              kind: 'historical',
              icon: <History className={raisedBedFieldBadgeArtClassName} />,
              tone: 'cream',
          }
        : isGreenhouseSeedling
          ? {
                kind: 'greenhouse',
                icon: <Home className={raisedBedFieldBadgeGlyphClassName} />,
                tone: 'grass',
            }
          : harvestValue && !isHarvested
            ? {
                  kind: 'ready',
                  icon: <Sprout className={raisedBedFieldBadgeArtClassName} />,
                  tone: 'sunflower',
              }
            : isHarvested
              ? {
                    kind: 'harvested',
                    icon: (
                        <Check className={raisedBedFieldBadgeGlyphClassName} />
                    ),
                    tone: 'grass',
                }
              : null;
    const scheduledSowingDate = parseScheduledSowingDateValue(
        field.plantScheduledDate,
    );
    const shouldShowScheduledSowingDate =
        triggerVariant === 'field' &&
        plantingState === 'ordered' &&
        Boolean(scheduledSowingDate);
    const visiblePlantHistory =
        triggerVariant === 'field' ? plantHistory.slice(-2) : [];
    const shouldShowAllPlantHistory =
        triggerVariant === 'field' && plantHistory.length > 2;
    const shouldShowIndicatorStack =
        triggerVariant === 'field' &&
        (Boolean(fieldBadge) || plantHistory.length > 0);
    const greenhouseRecommendationStatus =
        isGreenhouseSeedling &&
        (field.plantStatus === 'pendingVerification' ||
            field.plantStatus === 'sowed' ||
            field.plantStatus === 'sprouted')
            ? field.plantStatus
            : undefined;
    const localizedStatus = plantFieldStatusLabel(
        field.plantStatus ?? undefined,
    );
    const currentPlantIdentity = selectedPlanting
        ? undefined
        : getRaisedBedFieldActivePlantIdentity(field);
    const canChangeStatus = Boolean(
        currentPlantIdentity &&
            field.plantStatus &&
            userAllowedPlantStatusTransitions[field.plantStatus]?.length,
    );
    const statusContent = (
        <>
            <GamePlantStatusIcon
                status={field.plantStatus ?? undefined}
                className="size-7 shrink-0"
                aria-hidden="true"
            />
            <Typography level="body1" className="text-center" semiBold>
                {localizedStatus.shortLabel}
            </Typography>
        </>
    );
    const statusTrigger =
        field.active && currentPlantIdentity ? (
            <button
                type="button"
                className="border bg-card rounded-full shrink-0 size-[100px] aspect-square shadow flex flex-col gap-1 items-center justify-center pointer-events-auto transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-lime-700 focus-visible:ring-offset-2"
                aria-label={
                    canChangeStatus
                        ? `Promijeni stanje biljke: ${localizedStatus.shortLabel}`
                        : `Stanje biljke: ${localizedStatus.shortLabel}`
                }
            >
                {statusContent}
            </button>
        ) : (
            <Stack
                alignItems="center"
                className="border bg-card rounded-full shrink-0 size-[100px] aspect-square shadow flex items-center justify-center"
            >
                {statusContent}
            </Stack>
        );
    const avatarTrigger = (
        <button
            type="button"
            aria-hidden={leaving ? true : undefined}
            className={cx(
                raisedBedFieldCreamBadgeClassName,
                leaving && gameFadeOutClassName,
            )}
            inert={leaving ? true : undefined}
            title={`Povijest biljke: ${plantSort.information.name}`}
            aria-label={`Povijest biljke ${plantSort.information.name}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
        >
            <PlantOrSortImage
                plantSort={plantSort}
                width={26}
                height={26}
                className={raisedBedFieldBadgeAvatarClassName}
            />
        </button>
    );
    const fieldTrigger = (
        <RaisedBedFieldItemButton
            appearance={
                plantingState
                    ? 'ordered'
                    : isReadyToHarvest
                      ? 'ready'
                      : 'planted'
            }
            positionIndex={positionIndex}
            disabled={interactionDisabled}
            className={
                interactionDisabled
                    ? 'pointer-events-none'
                    : 'pointer-events-auto'
            }
            aria-label={
                selectedPlanting
                    ? `Otvori detalje biljke ${plantSort.information.name} na polju ${positionIndex + 1}${plantingState ? ` · ${raisedBedFieldPlantingLabels[plantingState]}` : ''}`
                    : undefined
            }
            data-advanced-sowing-details-trigger={
                selectedPlanting ? `advanced:${selectedPlanting.id}` : undefined
            }
            data-advanced-sowing-field-plant={
                selectedPlanting ? `advanced:${selectedPlanting.id}` : undefined
            }
            data-advanced-sowing-field-segment={
                selectedPlanting ? `advanced:${selectedPlanting.id}` : undefined
            }
        >
            {isGreenhouseSeedling ? (
                <GreenhouseSeedlingPlantVisual
                    plantSort={plantSort}
                    imageSize={44}
                />
            ) : (
                <PlantOrSortImage
                    plantSort={plantSort}
                    className={raisedBedFieldArtClassName}
                    width={52}
                    height={52}
                />
            )}
            {isReadyToHarvest ? <RaisedBedFieldReadyPill /> : null}
            {showGrowthBar && !shouldShowScheduledSowingDate ? (
                <RaisedBedFieldGrowthBar
                    progress={growthProgress}
                    stoppedLabel={growthStoppedLabel}
                />
            ) : null}
            {shouldShowScheduledSowingDate && scheduledSowingDate && (
                <ScheduledSowingDateBadge date={scheduledSowingDate} />
            )}
            {plantingState && (
                <RaisedBedFieldPlantingLabel state={plantingState} />
            )}
        </RaisedBedFieldItemButton>
    );
    const indicatorStack = shouldShowIndicatorStack ? (
        <RaisedBedFieldIconStack>
            {shouldShowAllPlantHistory && (
                <RaisedBedFieldPlantHistoryModal
                    entries={plantHistory}
                    raisedBedId={raisedBedId}
                    trigger={
                        <button
                            type="button"
                            aria-hidden={plantHistoryLeaving ? true : undefined}
                            className={cx(
                                raisedBedFieldCreamBadgeClassName,
                                plantHistoryLeaving && gameFadeOutClassName,
                            )}
                            inert={plantHistoryLeaving ? true : undefined}
                            title={`Povijest biljaka (${plantHistory.length})`}
                            aria-label={`Prikaži povijest biljaka za polje ${positionIndex + 1}`}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => event.stopPropagation()}
                            onKeyDown={(event) => event.stopPropagation()}
                        >
                            <MoreHorizontal
                                className={raisedBedFieldBadgeGlyphClassName}
                            />
                        </button>
                    }
                />
            )}
            {visiblePlantHistory.map((historyEntry) => (
                <RaisedBedFieldItemPlanted
                    raisedBed={raisedBed}
                    gardenId={gardenId}
                    key={
                        historyEntry.plantPlaceEventId ??
                        `${historyEntry.positionIndex}-${historyEntry.plantSortId}`
                    }
                    fieldOverride={historyEntry}
                    isHistorical
                    leaving={plantHistoryLeaving}
                    positionIndex={positionIndex}
                    raisedBedId={raisedBedId}
                    triggerVariant="avatar"
                />
            ))}
            {fieldBadge && (
                <button
                    type="button"
                    className={
                        fieldBadge.tone === 'cream'
                            ? raisedBedFieldCreamBadgeClassName
                            : raisedBedFieldBadgeClassName
                    }
                    data-field-badge={fieldBadge.kind}
                    data-tone={
                        fieldBadge.tone === 'cream'
                            ? undefined
                            : fieldBadge.tone
                    }
                    title={modalTitle}
                    aria-label={modalTitle}
                    onPointerDown={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                        event.stopPropagation();
                        openPlantDetails();
                    }}
                >
                    {fieldBadge.icon}
                </button>
            )}
        </RaisedBedFieldIconStack>
    ) : null;
    const defaultTrigger =
        triggerVariant === 'avatar' ? avatarTrigger : fieldTrigger;
    const trigger =
        triggerOverride === undefined ? defaultTrigger : triggerOverride;
    const wrapWithPlantTabs = (content: ReactElement) =>
        plantTabs ? (
            <Tabs
                className="flex flex-col"
                onValueChange={plantTabs.onValueChange}
                value={plantTabs.value}
            >
                <RaisedBedPlantTabsList tabs={plantTabs.items} />
                <TabsContent
                    className="mt-4"
                    forceMount
                    value={plantTabs.value}
                >
                    {content}
                </TabsContent>
            </Tabs>
        ) : (
            content
        );

    const modal = (
        <GameModal
            open={open}
            onOpenChange={(nextOpen) => {
                if (nextOpen) {
                    track('game_planted_item_opened', {
                        active_tab: activeTab,
                        is_historical: isHistorical,
                        plant_sort_id: plantSort.id,
                        position_index: positionIndex,
                        raised_bed_id: raisedBedId,
                    });
                }
                if (!isOpenControlled) {
                    setInternalOpen(nextOpen);
                }
                onOpenChange?.(nextOpen);
            }}
            title={modalTitle}
            className="max-w-xl overflow-x-hidden"
            trigger={trigger ?? undefined}
        >
            {wrapWithPlantTabs(
                <Stack spacing={4} className="min-w-0 max-w-full">
                    <Row spacing={4} className="items-center md:pr-8">
                        {isGreenhouseSeedling ? (
                            <GreenhouseSeedlingPlantVisual
                                plantSort={plantSort}
                                imageSize={60}
                            />
                        ) : (
                            <PlantOrSortImage
                                plantSort={plantSort}
                                width={60}
                                height={60}
                            />
                        )}
                        <Stack spacing={1} className="min-w-0 flex-1">
                            <Typography
                                level="h4"
                                component="h1"
                                className="truncate line-clamp-2"
                                title={plantSort.information.name}
                            >
                                {plantSort.information.name}
                            </Typography>
                            <Link
                                href={plantDetailsUrl}
                                target="_blank"
                                aria-label="Detalji o biljci"
                                className="inline-flex mb-1 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-muted-foreground/60 shrink-0"
                                onClick={() =>
                                    track('game_field_plant_details_opened', {
                                        plant_sort_id: plantSort.id,
                                        position_index: positionIndex,
                                        raised_bed_id: raisedBedId,
                                    })
                                }
                            >
                                <ExternalLink className="size-4" />
                                <span>Detalji</span>
                            </Link>
                        </Stack>
                        {!isHistorical && (
                            // Suncokret and the photos stand side by side as
                            // a pair of 44 px game pieces.
                            <Row spacing={2} className="shrink-0 items-center">
                                <SuncokretChatTrigger
                                    title="Pitaj Suncokreta o ovoj kartici biljke"
                                    size="md"
                                    target={{
                                        conversationLabel:
                                            suncokretContextConversationLabel({
                                                plantName:
                                                    plantSort.information.name,
                                                raisedBedName: raisedBed.name,
                                                uiContext: chatUiContext,
                                            }),
                                        gardenId: gardenId,
                                        positionIndex,
                                        raisedBedId,
                                        uiContext: chatUiContext,
                                    }}
                                />
                                <RaisedBedPhotosModal
                                    gardenId={gardenId}
                                    raisedBedId={raisedBedId}
                                    subjectName={plantSort.information.name}
                                    positionIndex={positionIndex}
                                />
                            </Row>
                        )}
                    </Row>
                    <Tabs
                        value={activeTab}
                        onValueChange={(value: string) => {
                            track('game_raised_bed_tab_opened', {
                                plant_sort_id: plantSort.id,
                                position_index: positionIndex,
                                raised_bed_id: raisedBedId,
                                tab: value,
                            });
                            setActiveTab(value as RaisedBedFieldTabValue);
                        }}
                        className="flex flex-col"
                    >
                        <RaisedBedDetailsTabsList
                            view="plant"
                            showOperations={!isHistorical}
                        />
                        {!isHistorical && (
                            <TabsContent
                                className={raisedBedTabPanelClassName}
                                value="operations"
                            >
                                {selectedPlanting ? (
                                    <SelectedPlantingOperations
                                        gardenId={gardenId}
                                        raisedBedId={raisedBedId}
                                        planting={selectedPlanting}
                                    />
                                ) : (
                                    <RaisedBedFieldOperationsTab
                                        gardenId={gardenId}
                                        raisedBedId={raisedBedId}
                                        positionIndex={positionIndex}
                                        plantSortId={field.plantSortId}
                                    />
                                )}
                            </TabsContent>
                        )}
                        <TabsContent
                            className={raisedBedTabPanelClassName}
                            data-plant-details-bed={raisedBedId}
                            data-plant-details-confirmed={hasConfirmedPlanting(
                                field.plantStatus,
                            )}
                            data-plant-details-garden={gardenId}
                            data-plant-details-position={positionIndex}
                            data-plant-details-tab="diary"
                            value="diary"
                        >
                            <ScrollArea
                                className="-mx-4 md:-mx-6"
                                viewportClassName="max-h-96"
                                contentClassName="pl-4 pr-2 md:pl-6 md:pr-2"
                            >
                                {selectedPlanting ? (
                                    <SelectedPlantingDiary
                                        gardenId={gardenId}
                                        raisedBedId={raisedBedId}
                                        plantingId={selectedPlanting.id}
                                    />
                                ) : (
                                    <RaisedBedOperationHistoryList
                                        raisedBedId={raisedBed.id}
                                        positionIndex={positionIndex}
                                        disableActions={isHistorical}
                                    />
                                )}
                            </ScrollArea>
                        </TabsContent>
                        <TabsContent
                            className={raisedBedTabPanelClassName}
                            data-plant-details-bed={raisedBedId}
                            data-plant-details-confirmed={hasConfirmedPlanting(
                                field.plantStatus,
                            )}
                            data-plant-details-garden={gardenId}
                            data-plant-details-position={positionIndex}
                            data-plant-details-tab="lifecycle"
                            value="lifecycle"
                        >
                            <Stack spacing={4}>
                                {isGreenhouseSeedling ? (
                                    <GreenhouseSeedlingProgress
                                        field={field}
                                        plantAttributes={plantAttributes}
                                        lifecycleData={
                                            greenhouseSeedlingLifecycleData
                                        }
                                        plantDetailsUrl={plantDetailsUrl}
                                        statusTrigger={
                                            field.active &&
                                            currentPlantIdentity ? (
                                                <RaisedBedFieldStatusChange
                                                    sowedAt={field.plantSowDate}
                                                    statusChanges={getActivePlantCycleStatusChanges(
                                                        field.plantCycles,
                                                    )}
                                                    expectedPlantCycleEventId={
                                                        currentPlantIdentity.plantPlaceEventId
                                                    }
                                                    expectedPlantCycleVersionEventId={
                                                        currentPlantIdentity.plantCycleVersionEventId
                                                    }
                                                    expectedPlantSortId={
                                                        currentPlantIdentity.plantSortId
                                                    }
                                                    raisedBedId={raisedBedId}
                                                    positionIndex={
                                                        positionIndex
                                                    }
                                                    currentStatus={
                                                        field.plantStatus ??
                                                        undefined
                                                    }
                                                    trigger={statusTrigger}
                                                />
                                            ) : (
                                                statusTrigger
                                            )
                                        }
                                    />
                                ) : (
                                    <RaisedBedFieldLifecycleTab
                                        raisedBedId={raisedBedId}
                                        positionIndex={positionIndex}
                                        field={field}
                                        plantSort={plantSort}
                                        lifecycleData={lifecycleData}
                                        gardenId={gardenId}
                                        disableFieldActions={Boolean(
                                            selectedPlanting,
                                        )}
                                        onShowOperations={() =>
                                            setActiveTab('operations')
                                        }
                                    />
                                )}
                                {isGreenhouseSeedling && !selectedPlanting && (
                                    <GreenhouseSeedlingTransplantAction
                                        gardenId={gardenId}
                                        raisedBedId={raisedBedId}
                                        positionIndex={positionIndex}
                                    />
                                )}
                                {isGreenhouseSeedling &&
                                    !selectedPlanting &&
                                    greenhouseRecommendationStatus &&
                                    typeof field.plantSortId === 'number' && (
                                        <RecommendationsCard
                                            onShowOperations={() =>
                                                setActiveTab('operations')
                                            }
                                            gardenId={gardenId}
                                            raisedBedId={raisedBedId}
                                            positionIndex={positionIndex}
                                            plantStatus={
                                                greenhouseRecommendationStatus
                                            }
                                            plantSortId={field.plantSortId}
                                        />
                                    )}
                                {selectedPlanting && (
                                    <RaisedBedAdvancedSowingPlantingDetails
                                        planting={selectedPlanting}
                                    />
                                )}
                            </Stack>
                        </TabsContent>
                    </Tabs>
                    {/* Phones: the bottom sheet has no close medallion. */}
                    <GameCandyButton
                        tone="cream"
                        size="sm"
                        className="self-end md:hidden"
                        onClick={() => {
                            if (!isOpenControlled) {
                                setInternalOpen(false);
                            }
                            onOpenChange?.(false);
                        }}
                    >
                        Zatvori
                    </GameCandyButton>
                </Stack>,
            )}
        </GameModal>
    );

    if (triggerOverride === undefined && triggerVariant === 'field') {
        return (
            <div className="relative size-full">
                {modal}
                {!interactionDisabled && indicatorStack}
            </div>
        );
    }

    return modal;
}
