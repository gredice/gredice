import { Button } from '@gredice/ui/Button';
import { GameRaisedBedIcon as RaisedBedIcon } from '@gredice/ui/GameIcons';
import {
    Close,
    ExternalLink,
    MapPin,
    ShoppingCart,
    Timer,
    Truck,
} from '@gredice/ui/icons';
import { TimeRange } from '@gredice/ui/LocalDateTime';
import {
    getOperationCoverImageUrl,
    OperationImage,
} from '@gredice/ui/OperationImage';
import { PaperNote } from '@gredice/ui/PaperNote';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { DeliveryRequestData } from '../../hooks/useDeliveryRequests';
import { KnownPages } from '../../knownPages';
import {
    CANCEL_REASON_OPTIONS,
    DeliveryCancelRequestModal,
} from './DeliveryCancelRequestModal';
import { DeliveryStatusChip } from './DeliveryStatusChip';

function canCancelRequest(request: DeliveryRequestData): boolean {
    if (request.state !== 'pending' && request.state !== 'confirmed') {
        return false;
    }

    return true;
}

function formatFieldPosition(positionIndex: number | null | undefined): string {
    if (positionIndex == null) return '';
    // Position index is 0-based, convert to human-readable (1-9)
    return `Polje ${positionIndex + 1}`;
}

export function DeliveryRequestRow({
    request,
    showSlot = true,
    showDestination = true,
}: {
    request: DeliveryRequestData;
    showSlot?: boolean;
    showDestination?: boolean;
}) {
    const canCancel = canCancelRequest(request);
    const operationData = request.operationData;
    const operationCoverUrl = operationData?.image?.cover?.url;
    const plantSort = request.plantSort;

    // Prefer plantSort info over operation entity info when there's a field position
    const hasPlantSort = Boolean(plantSort?.information?.name);
    const displayName = hasPlantSort
        ? plantSort?.information?.name
        : operationData?.information?.label || operationData?.information?.name;
    const hasOperationDetails = displayName;
    const raisedBedName = request.raisedBed?.name;
    const raisedBedPhysicalId = request.raisedBed?.physicalId;
    const fieldPosition = formatFieldPosition(
        request.raisedBedField?.positionIndex,
    );
    const hasRaisedBedDetails = Boolean(
        raisedBedName || raisedBedPhysicalId || fieldPosition,
    );

    return (
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-2 md:items-center md:justify-between">
            <Stack spacing={2}>
                {/* Operation/Plant details */}
                {hasOperationDetails && (
                    <Row spacing={2}>
                        {hasPlantSort ? (
                            <PlantOrSortImage
                                plantSort={plantSort}
                                alt={displayName || 'Biljka'}
                                width={48}
                                height={48}
                                className="rounded-md shrink-0"
                            />
                        ) : (
                            <PlantOrSortImage
                                coverUrl={
                                    operationCoverUrl
                                        ? getOperationCoverImageUrl(
                                              operationCoverUrl,
                                          )
                                        : operationCoverUrl
                                }
                                alt={displayName || 'Biljka'}
                                width={48}
                                height={48}
                                className="rounded-md shrink-0"
                            />
                        )}
                        <Stack className="w-full min-w-0">
                            <Typography level="body1" semiBold noWrap>
                                {displayName}
                            </Typography>
                            {hasPlantSort && (
                                <Row spacing={2}>
                                    <OperationImage
                                        size={32}
                                        operation={{
                                            image: operationData?.image,
                                            information:
                                                operationData?.information,
                                        }}
                                    />
                                    <Typography level="body1">
                                        {operationData?.information?.label ||
                                            operationData?.information?.name}
                                    </Typography>
                                </Row>
                            )}
                            {hasRaisedBedDetails && (
                                <Row
                                    spacing={2}
                                    className="flex-wrap items-center gap-y-0.5"
                                >
                                    {(raisedBedName || raisedBedPhysicalId) && (
                                        <Row
                                            spacing={2}
                                            className="items-center"
                                        >
                                            {raisedBedPhysicalId && (
                                                <RaisedBedIcon
                                                    physicalId={
                                                        raisedBedPhysicalId
                                                    }
                                                    className="size-6"
                                                />
                                            )}
                                            {raisedBedName && (
                                                <Typography level="body3">
                                                    {raisedBedName}
                                                </Typography>
                                            )}
                                        </Row>
                                    )}
                                    {(raisedBedName || raisedBedPhysicalId) &&
                                        fieldPosition && (
                                            <Typography level="body3">
                                                •
                                            </Typography>
                                        )}
                                    {fieldPosition && (
                                        <Typography level="body3">
                                            {fieldPosition}
                                        </Typography>
                                    )}
                                </Row>
                            )}
                        </Stack>
                    </Row>
                )}

                {/* Delivery/Pickup mode indicator - only show if no operation details */}
                {!hasOperationDetails &&
                    (request.mode === 'delivery' ? (
                        <Row spacing={2}>
                            <Truck className="size-5 shrink-0" />
                            <Typography>Dostava</Typography>
                        </Row>
                    ) : (
                        <Row spacing={2}>
                            <ShoppingCart className="size-5 shrink-0" />
                            <Typography>Preuzimanje</Typography>
                        </Row>
                    ))}

                {showDestination && request.address && (
                    <Row spacing={2} alignItems="start">
                        <MapPin className="size-4 mt-0.5 text-muted-foreground" />
                        <Stack spacing={1}>
                            <Typography level="body2">
                                {request.address.label}
                            </Typography>
                            <Typography level="body3" secondary>
                                {request.address.street1}
                                {request.address.street2 &&
                                    `, ${request.address.street2}`}
                                <br />
                                {request.address.postalCode}{' '}
                                {request.address.city}
                            </Typography>
                        </Stack>
                    </Row>
                )}

                {showDestination && request.location && (
                    <Row spacing={2}>
                        <MapPin className="size-4 text-muted-foreground" />
                        <Typography level="body2">
                            {request.location.name}
                        </Typography>
                    </Row>
                )}

                {request.slot && showSlot && (
                    <Row spacing={2}>
                        <Timer className="size-4 text-muted-foreground" />
                        <Typography level="body2">
                            <TimeRange
                                startAt={request.slot.startAt}
                                endAt={request.slot.endAt}
                            />
                        </Typography>
                    </Row>
                )}

                {request.requestNotes && (
                    <Stack spacing={1}>
                        <Typography level="body3" secondary>
                            Napomene:
                        </Typography>
                        <PaperNote
                            noteKey={request.id}
                            aria-label="Napomena dostave"
                        >
                            {request.requestNotes}
                        </PaperNote>
                    </Stack>
                )}
            </Stack>
            <Stack className="items-end">
                <Row spacing={2} className="flex-wrap justify-end">
                    {request.trace && (
                        <Button
                            variant="outlined"
                            color="neutral"
                            size="sm"
                            href={KnownPages.GrediceHarvestTrace(
                                request.trace.publicPath,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            startDecorator={<ExternalLink className="size-4" />}
                        >
                            Trag
                        </Button>
                    )}
                    <DeliveryStatusChip state={request.state} />
                    {canCancel && (
                        <DeliveryCancelRequestModal
                            request={request}
                            trigger={
                                <Button
                                    variant="outlined"
                                    color="danger"
                                    size="sm"
                                    startDecorator={
                                        <Close className="size-4" />
                                    }
                                >
                                    Otkaži
                                </Button>
                            }
                        />
                    )}
                </Row>
                {request.cancelReason && (
                    <Typography
                        level="body3"
                        className="text-balance text-right"
                    >
                        Razlog:{' '}
                        {CANCEL_REASON_OPTIONS.find(
                            (opt) => opt.value === request.cancelReason,
                        )?.label || request.cancelReason}
                    </Typography>
                )}
            </Stack>
        </div>
    );
}
