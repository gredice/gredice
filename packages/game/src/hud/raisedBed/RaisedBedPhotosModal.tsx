import { Alert } from '@gredice/ui/Alert';
import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { GameCameraIcon as Camera } from '@gredice/ui/GameIcons';
import { ImageGallery } from '@gredice/ui/ImageGallery';
import { Navigate } from '@gredice/ui/icons';
import { NoDataPlaceholder } from '@gredice/ui/NoDataPlaceholder';
import { PaperNote } from '@gredice/ui/PaperNote';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useMemo } from 'react';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useGardenOperations } from '../../hooks/useGardenOperations';
import { useOperationDefinitions } from '../../hooks/useOperations';
import { useRaisedBedAiHistory } from '../../hooks/useRaisedBedAiHistory';
import { useSetShoppingCartItem } from '../../hooks/useSetShoppingCartItem';
import { GameModal } from '../../shared-ui/game-modal';
import { gameSocketClassName } from '../../shared-ui/game-pieces/GamePieces';
import { sortOperationTasksNewestFirst } from '../gardenOperationOrdering';
import { RaisedBedDiaryAiAction } from './RaisedBedDiaryAiAction';
import {
    buildFieldPositionById,
    getAiHistoryForOperation,
    getOperationReferenceDate,
} from './raisedBedOperationHistory';
import { OperationScheduleModal } from './shared/OperationScheduleModal';

const PHOTO_PAGE_SIZE = 20;
const PLANT_PHOTO_OPERATION_NAME = 'plantPhoto';

type RaisedBedPhotosModalProps = {
    gardenId: number;
    raisedBedId: number;
    subjectName: string;
    positionIndex?: number;
    triggerPlacement?: 'hud' | 'header' | 'cover';
    hideWhenEmpty?: boolean;
    className?: string;
};

function getDateLabel(value: string | Date | null | undefined) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date.toLocaleDateString('hr-HR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

function getPhotoCountLabel(photoCount: number) {
    if (photoCount === 1) {
        return '1 fotografija';
    }

    if (photoCount > 1 && photoCount < 5) {
        return `${photoCount} fotografije`;
    }

    return `${photoCount} fotografija`;
}

function isGenericPhotoOperationName(name: string) {
    return /^fotografiranje\b/iu.test(name.trim());
}

function RaisedBedPhotoThumbnail({
    fallback,
    imageUrl,
}: {
    fallback?: ReactNode;
    imageUrl: string | undefined;
}) {
    return (
        <span className="relative flex size-full items-center justify-center overflow-hidden rounded-[inherit]">
            {imageUrl ? (
                <>
                    {/** biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts. */}
                    <img
                        src={imageUrl}
                        alt=""
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105"
                        data-raised-bed-photo-media
                        loading="lazy"
                    />
                </>
            ) : (
                <span
                    className="flex size-full items-center justify-center transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105"
                    data-raised-bed-photo-media
                >
                    {fallback ?? (
                        <Camera className="size-5 text-muted-foreground" />
                    )}
                </span>
            )}
            <span
                className="pointer-events-none absolute inset-0 bg-white/30 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                data-raised-bed-photo-hover-overlay
            />
        </span>
    );
}

export function RaisedBedPhotosModal({
    gardenId,
    raisedBedId,
    subjectName,
    positionIndex,
    triggerPlacement = 'header',
    hideWhenEmpty = false,
    className,
}: RaisedBedPhotosModalProps) {
    const { data: currentGarden } = useCurrentGarden();
    const { data: operationsData } = useOperationDefinitions();
    const setShoppingCartItem = useSetShoppingCartItem();
    const history = useGardenOperations({
        includeCompleted: true,
        pageSize: PHOTO_PAGE_SIZE,
        raisedBedId,
        positionIndex,
    });
    const { data: aiHistoryEntries } = useRaisedBedAiHistory(
        gardenId,
        raisedBedId,
        { enabled: Boolean(gardenId && raisedBedId) },
    );
    const fieldPositionById = useMemo(
        () => buildFieldPositionById(currentGarden),
        [currentGarden],
    );
    const operationDataById = useMemo(
        () =>
            new Map(
                (operationsData ?? []).map((operation) => [
                    operation.id,
                    operation,
                ]),
            ),
        [operationsData],
    );
    const photoOperations = useMemo(
        () =>
            sortOperationTasksNewestFirst(
                history.data?.pages
                    .flatMap((page) => page.items)
                    .filter((operation) => operation.imageUrls.length > 0) ??
                    [],
            ),
        [history.data?.pages],
    );
    const photoCount = photoOperations.reduce(
        (count, operation) => count + operation.imageUrls.length,
        0,
    );
    const latestImageUrls = Array.from(
        new Set(photoOperations.flatMap((operation) => operation.imageUrls)),
    ).slice(0, 3);
    const latestImageUrl = latestImageUrls[0];
    const isFieldScoped = typeof positionIndex === 'number';
    const plantPhotoOperation = isFieldScoped
        ? operationsData?.find(
              (operation) =>
                  operation.information.name === PLANT_PHOTO_OPERATION_NAME &&
                  operation.attributes.application === 'plant' &&
                  operation.attributes.internal !== true,
          )
        : undefined;
    const triggerLabel = isFieldScoped
        ? `Fotografije biljke ${subjectName}`
        : `Fotografije gredice ${subjectName}`;
    const modalTitle = isFieldScoped
        ? 'Fotografije biljke'
        : 'Fotografije gredice';
    const shouldSearchOlderPhotos =
        hideWhenEmpty || triggerPlacement === 'cover';
    const shouldFetchOlderPhotos =
        shouldSearchOlderPhotos &&
        photoCount === 0 &&
        !history.isLoading &&
        !history.isError &&
        !history.isFetchingNextPage &&
        Boolean(history.hasNextPage);

    useEffect(() => {
        if (!shouldFetchOlderPhotos) {
            return;
        }

        void history.fetchNextPage();
    }, [history.fetchNextPage, shouldFetchOlderPhotos]);

    if (hideWhenEmpty && (history.isError || photoCount === 0)) {
        return null;
    }

    const stackedThumbnail = (
        <span
            className="relative flex size-full items-center justify-center overflow-hidden rounded-[0.625rem] transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
            data-raised-bed-photo-media
        >
            {latestImageUrls.length > 0 ? (
                latestImageUrls.map((imageUrl, index) => (
                    <span
                        key={imageUrl}
                        className="absolute overflow-hidden rounded-[inherit] border border-white/80 bg-muted shadow-sm"
                        style={{
                            inset: index === 0 ? 0 : `${index * 4}px`,
                            zIndex: latestImageUrls.length - index,
                            transform:
                                index === 0
                                    ? undefined
                                    : `translate(${index * 4}px, ${index * -3}px) rotate(${index * 4}deg)`,
                        }}
                    >
                        {/** biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts. */}
                        <img
                            src={imageUrl}
                            alt=""
                            className="size-full object-cover"
                            loading="lazy"
                        />
                    </span>
                ))
            ) : (
                <Camera className="size-7" />
            )}
        </span>
    );

    const trigger =
        triggerPlacement === 'cover' ? (
            <button
                type="button"
                className={cx(
                    'group relative inline-flex size-20 shrink-0 items-center justify-center rounded-xl p-0 transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-lime-700 focus-visible:ring-offset-2 hover:cursor-zoom-in',
                    latestImageUrl
                        ? 'overflow-hidden shadow-sm ring-1 ring-black/10 hover:shadow-md'
                        : 'overflow-visible',
                    className,
                )}
                aria-label={triggerLabel}
                data-raised-bed-photo-trigger={triggerPlacement}
                title={triggerLabel}
            >
                <RaisedBedPhotoThumbnail
                    imageUrl={latestImageUrl}
                    fallback={
                        <BlockImage
                            blockName="Raised_Bed"
                            width={80}
                            height={80}
                            className="size-full"
                        />
                    }
                />
            </button>
        ) : triggerPlacement === 'hud' ? (
            <button
                type="button"
                className={cx(
                    'group relative inline-flex size-10 min-h-10 shrink-0 items-center justify-center overflow-hidden rounded-xl p-0 shadow-sm ring-1 ring-black/10 transition hover:cursor-zoom-in hover:shadow-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-lime-700 focus-visible:ring-offset-2',
                    className,
                )}
                aria-label={triggerLabel}
                data-raised-bed-photo-trigger={triggerPlacement}
                title={triggerLabel}
            >
                <RaisedBedPhotoThumbnail imageUrl={latestImageUrl} />
            </button>
        ) : (
            // A raised socket the photos stand in, the size of the
            // medallions beside it in the plant header.
            <button
                type="button"
                className={cx(
                    gameSocketClassName,
                    'group size-11 shrink-0 p-1 hover:cursor-zoom-in focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-primary',
                    className,
                )}
                aria-label={triggerLabel}
                data-raised-bed-photo-trigger={triggerPlacement}
                title={triggerLabel}
            >
                {stackedThumbnail}
                <span
                    className="pointer-events-none absolute inset-1 rounded-[0.625rem] bg-white/30 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                    data-raised-bed-photo-hover-overlay
                />
                {photoCount > 0 && (
                    <span
                        className="absolute -bottom-1 -right-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground shadow-sm"
                        data-raised-bed-photo-count
                    >
                        {photoCount}
                    </span>
                )}
            </button>
        );

    return (
        <GameModal
            title={modalTitle}
            className="overflow-x-hidden md:max-w-5xl"
            trigger={trigger}
        >
            <Stack
                spacing={4}
                className="min-w-0 max-w-full"
                data-raised-bed-photos-modal
            >
                <Row
                    spacing={4}
                    className="min-w-0 flex-wrap items-start justify-between gap-y-2 md:pr-8"
                >
                    <Stack spacing={1} className="min-w-0">
                        <Typography level="h4" component="h1">
                            {modalTitle}
                        </Typography>
                        <Typography level="body2" secondary>
                            {subjectName}
                        </Typography>
                    </Stack>
                    {(photoCount > 0 || plantPhotoOperation) && (
                        <Row spacing={2} className="flex-wrap justify-end">
                            {photoCount > 0 && (
                                <Chip variant="soft">
                                    {getPhotoCountLabel(photoCount)}
                                </Chip>
                            )}
                            {plantPhotoOperation && (
                                <OperationScheduleModal
                                    gardenId={gardenId}
                                    operation={plantPhotoOperation}
                                    onConfirm={async (
                                        scheduledDate,
                                        requestNote,
                                    ) => {
                                        await setShoppingCartItem.mutateAsync({
                                            amount: 1,
                                            entityId:
                                                plantPhotoOperation.id.toString(),
                                            entityTypeName:
                                                plantPhotoOperation.entityType
                                                    .name,
                                            gardenId,
                                            raisedBedId,
                                            positionIndex,
                                            additionalData: JSON.stringify({
                                                ...(requestNote
                                                    ? { requestNote }
                                                    : {}),
                                                scheduledDate:
                                                    scheduledDate.toISOString(),
                                            }),
                                        });
                                    }}
                                    positionIndex={positionIndex}
                                    raisedBedId={raisedBedId}
                                    trigger={
                                        <Button
                                            size="sm"
                                            disabled={
                                                setShoppingCartItem.isPending
                                            }
                                            startDecorator={
                                                <Camera className="size-4" />
                                            }
                                            data-raised-bed-photo-request
                                        >
                                            Zatraži fotografiju
                                        </Button>
                                    }
                                />
                            )}
                        </Row>
                    )}
                </Row>
                {history.isError && (
                    <Alert color="danger">
                        Došlo je do pogreške prilikom učitavanja fotografija.
                    </Alert>
                )}
                {history.isLoading && (
                    <Spinner
                        loading
                        loadingLabel="Učitavanje fotografija..."
                        className="mx-auto my-8 flex items-center justify-center"
                    />
                )}
                {!history.isLoading && !history.isError && photoCount === 0 && (
                    <NoDataPlaceholder className="p-4">
                        Nema zabilježenih fotografija.
                    </NoDataPlaceholder>
                )}
                {photoOperations.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                        {photoOperations.map((operation) => {
                            const operationData =
                                operation.entityTypeName === 'operation'
                                    ? operationDataById.get(operation.entityId)
                                    : undefined;
                            const entryName =
                                operationData?.information.label ??
                                operation.targetLabel;
                            const showEntryName =
                                !isGenericPhotoOperationName(entryName);
                            const operationPositionIndex =
                                positionIndex ??
                                (operation.raisedBedFieldId
                                    ? fieldPositionById.get(
                                          operation.raisedBedFieldId,
                                      )
                                    : undefined);
                            const referenceDate =
                                getOperationReferenceDate(operation);
                            const operationDateLabel =
                                getDateLabel(referenceDate);
                            const completionNotes =
                                operation.completionNotes?.trim();
                            const imageAltBase = showEntryName
                                ? entryName
                                : `${modalTitle} ${subjectName}`;

                            return (
                                <div
                                    key={`${operation.entityTypeName}-${operation.id}`}
                                    className="rounded-xl border bg-card p-3 shadow-xs"
                                    data-raised-bed-photo-entry
                                >
                                    <Stack spacing={3}>
                                        <Row
                                            spacing={2}
                                            className="min-w-0 flex-wrap items-start justify-between gap-y-2"
                                        >
                                            <Stack
                                                spacing={0.5}
                                                className="min-w-0"
                                            >
                                                {showEntryName && (
                                                    <Typography
                                                        level="body1"
                                                        semiBold
                                                        className="break-words"
                                                    >
                                                        {entryName}
                                                    </Typography>
                                                )}
                                                <Typography
                                                    level={
                                                        showEntryName
                                                            ? 'body3'
                                                            : 'body1'
                                                    }
                                                    semiBold={!showEntryName}
                                                    secondary={showEntryName}
                                                >
                                                    {operationDateLabel ??
                                                        'Fotografija'}
                                                </Typography>
                                            </Stack>
                                            {operation.imageUrls.length > 1 && (
                                                <Chip variant="soft">
                                                    {getPhotoCountLabel(
                                                        operation.imageUrls
                                                            .length,
                                                    )}
                                                </Chip>
                                            )}
                                        </Row>
                                        <ImageGallery
                                            images={operation.imageUrls.map(
                                                (imageUrl, imageIndex) => ({
                                                    src: imageUrl,
                                                    alt: `${imageAltBase} ${imageIndex + 1}`,
                                                }),
                                            )}
                                            previewAs="div"
                                            previewVariant="grid"
                                            previewWidth={220}
                                            previewLimitBeforeStack={5}
                                        />
                                        {completionNotes && (
                                            <PaperNote noteKey={operation.id}>
                                                {completionNotes}
                                            </PaperNote>
                                        )}
                                        <Row
                                            spacing={2}
                                            className="items-center justify-end gap-y-2"
                                        >
                                            <RaisedBedDiaryAiAction
                                                gardenId={gardenId}
                                                raisedBedId={raisedBedId}
                                                positionIndex={
                                                    operationPositionIndex
                                                }
                                                entryName={entryName}
                                                imageUrls={operation.imageUrls}
                                                referenceDate={referenceDate}
                                                historyEntries={getAiHistoryForOperation(
                                                    {
                                                        imageUrls:
                                                            operation.imageUrls,
                                                        entries:
                                                            aiHistoryEntries,
                                                    },
                                                )}
                                            />
                                        </Row>
                                    </Stack>
                                </div>
                            );
                        })}
                    </div>
                )}
                {history.hasNextPage && (
                    <Button
                        variant="plain"
                        size="sm"
                        loading={history.isFetchingNextPage}
                        onClick={() => history.fetchNextPage()}
                        endDecorator={<Navigate className="size-4" />}
                    >
                        Prikaži više
                    </Button>
                )}
            </Stack>
        </GameModal>
    );
}
