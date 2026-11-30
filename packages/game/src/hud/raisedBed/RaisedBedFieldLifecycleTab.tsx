import {
    canRemovePlantWithoutOperation,
    getActivePlantCycleStatusChanges,
    getHarvestPlantRemovalDisclaimer,
    plantFieldStatusLabel,
    userAllowedPlantStatusTransitions,
} from '@gredice/js/plants';
import { Button } from '@gredice/ui/Button';
import {
    GamePlantStatusIcon,
    GameShovelIcon as ShovelIcon,
} from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useLiveTime } from '../../hooks/useLiveTime';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { usePreviewWriteNotice } from '../../hooks/usePreviewWriteNotice';
import { useRaisedBedFieldRemove } from '../../hooks/useRaisedBedFieldRemove';
import { KnownPages } from '../../knownPages';
import {
    findRaisedBedFieldWithPlant,
    findRaisedBedOccupiedField,
    getRaisedBedFieldActivePlantIdentity,
    type RaisedBedFieldPlantHistoryEntry,
} from '../../utils/raisedBedFields';
import {
    isPlantFieldStatus,
    shouldShowPlantOperationRecommendations,
} from './featuredOperations';
import {
    getPlantLifecycleProgressData,
    PlantLifecycleProgress,
} from './PlantLifecycleProgress';
import { RaisedBedFieldStatusChange } from './RaisedBedFieldStatusChange';
import { RecommendationsCard } from './RecommendationsCard';

// TODO: Move to a separate file
export function useRaisedBedFieldLifecycleData(
    raisedBedId: number,
    positionIndex: number,
    includeInactive = false,
    fieldOverride?: RaisedBedFieldPlantHistoryEntry,
) {
    const { data: garden } = useCurrentGarden();
    const now = useLiveTime();
    const raisedBed = garden?.raisedBeds.find((bed) => bed.id === raisedBedId);
    const field =
        fieldOverride ??
        (includeInactive
            ? findRaisedBedFieldWithPlant(raisedBed?.fields, positionIndex)
            : findRaisedBedOccupiedField(raisedBed?.fields, positionIndex));
    const plantSortId = field?.plantSortId;
    const { data: plantSort } = usePlantSort(plantSortId);
    return getPlantLifecycleProgressData({
        field: raisedBed && field && plantSort ? field : null,
        now,
        plantAttributes: plantSort?.information.plant.attributes,
    });
}

export function RaisedBedFieldLifecycleTab({
    raisedBedId,
    positionIndex,
    includeInactive = false,
    fieldOverride,
    onShowOperations,
    disableFieldActions = false,
}: {
    raisedBedId: number;
    positionIndex: number;
    includeInactive?: boolean;
    fieldOverride?: RaisedBedFieldPlantHistoryEntry;
    onShowOperations?: () => void;
    disableFieldActions?: boolean;
}) {
    const { data: garden } = useCurrentGarden();
    const lifecycleData = useRaisedBedFieldLifecycleData(
        raisedBedId,
        positionIndex,
        includeInactive,
        fieldOverride,
    );
    const { blockPreviewWrite, notice } = usePreviewWriteNotice();
    const removeFieldMutation = useRaisedBedFieldRemove();

    const raisedBed = garden?.raisedBeds.find((bed) => bed.id === raisedBedId);
    const field =
        fieldOverride ??
        (includeInactive
            ? findRaisedBedFieldWithPlant(raisedBed?.fields, positionIndex)
            : findRaisedBedOccupiedField(raisedBed?.fields, positionIndex));
    const { data: plantSort } = usePlantSort(field?.plantSortId);

    if (!garden || !plantSort || !field) {
        return null;
    }

    const currentPlantIdentity = disableFieldActions
        ? undefined
        : getRaisedBedFieldActivePlantIdentity(field);
    const plantAttributes = plantSort.information.plant.attributes;
    const canRemoveWithoutOperation = canRemovePlantWithoutOperation({
        plantStatus: field.plantStatus,
        statusChanges: getActivePlantCycleStatusChanges(field.plantCycles),
        cleanHarvest: plantAttributes?.cleanHarvest,
    });

    const handleRemovePlant = async () => {
        if (!canRemoveWithoutOperation || !currentPlantIdentity) {
            return;
        }

        if (blockPreviewWrite()) return;

        try {
            await removeFieldMutation.mutateAsync({
                cleanHarvest: plantAttributes?.cleanHarvest,
                expectedPlantCycleEventId:
                    currentPlantIdentity.plantPlaceEventId,
                expectedPlantCycleVersionEventId:
                    currentPlantIdentity.plantCycleVersionEventId,
                expectedPlantSortId: currentPlantIdentity.plantSortId,
                raisedBedId,
                positionIndex,
            });
        } catch (error) {
            console.error('Failed to remove plant:', error);
            // TODO: Show error message to user
        }
    };

    const localizedStatus = plantFieldStatusLabel(
        field.plantStatus ?? undefined,
    );
    const canChangeStatus = Boolean(
        currentPlantIdentity &&
            field.plantStatus &&
            userAllowedPlantStatusTransitions[field.plantStatus]?.length,
    );

    const plantDetailsUrl = KnownPages.GredicePlantSort(
        plantSort.information.plant.information?.name ??
            plantSort.information.name,
        plantSort.information.name,
    );
    const plantStatus = isPlantFieldStatus(field.plantStatus)
        ? field.plantStatus
        : undefined;
    const showPaidPlantRemovalHint =
        !disableFieldActions &&
        field.active &&
        Boolean(field.toBeRemoved) &&
        !canRemoveWithoutOperation;
    const showPlantOperationRecommendations =
        shouldShowPlantOperationRecommendations(plantStatus);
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

    return (
        <Stack spacing={4}>
            {notice && (
                <Typography role="status" level="body2">
                    {notice}
                </Typography>
            )}
            <PlantLifecycleProgress
                field={field}
                plantAttributes={plantAttributes}
                lifecycleData={lifecycleData}
                plantDetailsUrl={plantDetailsUrl}
                statusTrigger={
                    field.active && currentPlantIdentity ? (
                        <RaisedBedFieldStatusChange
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
                            positionIndex={positionIndex}
                            currentStatus={field.plantStatus ?? undefined}
                            sowedAt={field.plantSowDate}
                            statusChanges={getActivePlantCycleStatusChanges(
                                field.plantCycles,
                            )}
                            trigger={statusTrigger}
                        />
                    ) : (
                        statusTrigger
                    )
                }
            />

            {!disableFieldActions &&
                field.active &&
                typeof field.plantSortId === 'number' &&
                showPlantOperationRecommendations && (
                    <RecommendationsCard
                        onShowOperations={onShowOperations}
                        gardenId={garden.id}
                        raisedBedId={raisedBedId}
                        positionIndex={positionIndex}
                        plantStatus={plantStatus}
                        plantSortId={field.plantSortId}
                    />
                )}

            {field.active &&
                canRemoveWithoutOperation &&
                currentPlantIdentity && (
                    <Row>
                        <Button
                            variant="solid"
                            fullWidth
                            loading={removeFieldMutation.isPending}
                            disabled={removeFieldMutation.isPending}
                            onClick={handleRemovePlant}
                            startDecorator={
                                <ShovelIcon className="size-5 shrink-0" />
                            }
                        >
                            Ukloni biljku
                        </Button>
                    </Row>
                )}

            {showPaidPlantRemovalHint && (
                <Typography level="body2" secondary>
                    {field.plantStatus === 'harvested'
                        ? getHarvestPlantRemovalDisclaimer(false)
                        : 'Uklanjanje ove biljke zasebna je radnja. Naruči je u kartici Radnje.'}
                </Typography>
            )}
        </Stack>
    );
}
