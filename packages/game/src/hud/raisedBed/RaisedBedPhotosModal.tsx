import { formatPrice } from '@gredice/js/currency';
import { BlockImage } from '@gredice/ui/BlockImage';
import { GameCameraIcon as Camera } from '@gredice/ui/GameIcons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Spinner } from '@gredice/ui/Spinner';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useGardenOperations } from '../../hooks/useGardenOperations';
import { useOperationDefinitions } from '../../hooks/useOperations';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { useRaisedBedAiHistory } from '../../hooks/useRaisedBedAiHistory';
import { useSetShoppingCartItem } from '../../hooks/useSetShoppingCartItem';
import { useShoppingCart } from '../../hooks/useShoppingCart';
import { useIsLocalHudPreview } from '../../localPreview';
import { GameModal, GameModalHeader } from '../../shared-ui/game-modal';
import { gamePopClassName } from '../../shared-ui/game-motion';
import {
    GameCandyButton,
    gameSocketClassName,
    gameTagClassName,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import { sortOperationTasksNewestFirst } from '../gardenOperationOrdering';
import { RaisedBedDiaryAiAction } from './RaisedBedDiaryAiAction';
import { RaisedBedPhotoAlbum } from './RaisedBedPhotoAlbum';
import styles from './RaisedBedPhotosModal.module.css';
import {
    buildFieldPositionById,
    getAiHistoryForOperation,
    getOperationReferenceDate,
} from './raisedBedOperationHistory';
import { OperationScheduleModal } from './shared/OperationScheduleModal';

const PHOTO_PAGE_SIZE = 20;
const PLANT_PHOTO_OPERATION_NAME = 'plantPhoto';
/** A photo request a gardener has not completed yet. */
const PENDING_PHOTO_REQUEST_STATUSES = new Set(['new', 'planned', 'assigned']);

type RaisedBedPhotosModalProps = {
    gardenId: number;
    raisedBedId: number;
    subjectName: string;
    positionIndex?: number;
    triggerPlacement?: 'hud' | 'header' | 'cover';
    hideWhenEmpty?: boolean;
    className?: string;
};

function parseDate(value: string | Date | null | undefined) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getDateLabel(value: string | Date | null | undefined) {
    return (
        parseDate(value)?.toLocaleDateString('hr-HR', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }) ?? null
    );
}

/** "11. svi": the date on the tag of a thumbnail or a request. */
function getShortDateLabel(value: string | Date | null | undefined) {
    return (
        parseDate(value)?.toLocaleDateString('hr-HR', {
            day: 'numeric',
            month: 'short',
        }) ?? null
    );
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
    inTitle = false,
}: {
    fallback?: ReactNode;
    imageUrl: string | undefined;
    inTitle?: boolean;
}) {
    const [loadedImage, setLoadedImage] = useState<string>();
    const ready = !imageUrl || loadedImage === imageUrl;
    return (
        <span
            className={cx(
                'relative flex size-full items-center justify-center overflow-hidden rounded-[inherit]',
                inTitle &&
                    'transition-opacity duration-[var(--motion-duration-enter)] ease-[var(--motion-ease-out)]',
                inTitle && !ready && 'opacity-0',
            )}
            data-raised-bed-photo-ready={inTitle && ready ? true : undefined}
        >
            {imageUrl ? (
                <>
                    {/** biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts. */}
                    <img
                        src={imageUrl}
                        alt=""
                        className="size-full object-cover transition-[scale] duration-160 ease-out group-hover:scale-106 group-focus-visible:scale-106 motion-reduce:transition-none"
                        data-raised-bed-photo-media
                        loading="lazy"
                        onLoad={
                            inTitle ? () => setLoadedImage(imageUrl) : undefined
                        }
                    />
                </>
            ) : (
                <span
                    className="flex size-full items-center justify-center transition-[scale] duration-160 ease-out group-hover:scale-106 group-focus-visible:scale-106 motion-reduce:transition-none"
                    data-raised-bed-photo-media
                >
                    {fallback ?? (
                        <Camera className="size-5 text-muted-foreground" />
                    )}
                </span>
            )}
            <span
                className="pointer-events-none absolute inset-0 bg-white/30 opacity-0 transition-opacity duration-160 ease-out group-hover:opacity-100 group-focus-visible:opacity-100"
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
    const isLocalHudPreview = useIsLocalHudPreview();
    const { data: operationsData } = useOperationDefinitions();
    const setShoppingCartItem = useSetShoppingCartItem();
    // A request confirmed in this opening of the album pops its new tag in;
    // one already waiting when the album opened is simply there, also when
    // a confirmation finishes after the album was closed and opened again.
    const [albumOpening, setAlbumOpening] = useState(0);
    const [confirmedInOpening, setConfirmedInOpening] = useState<number | null>(
        null,
    );
    const photoRequestConfirmed = confirmedInOpening === albumOpening;
    const history = useGardenOperations({
        includeCompleted: true,
        pageSize: PHOTO_PAGE_SIZE,
        raisedBedId,
        positionIndex,
    });
    const { data: aiHistoryEntries } = useRaisedBedAiHistory(
        isLocalHudPreview ? 0 : gardenId,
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

    const { data: cart } = useShoppingCart(isFieldScoped);
    const fieldPlantSortId = isFieldScoped
        ? currentGarden?.raisedBeds
              .find((raisedBed) => raisedBed.id === raisedBedId)
              ?.fields.find(
                  (field) =>
                      field.positionIndex === positionIndex &&
                      typeof field.plantSortId === 'number',
              )?.plantSortId
        : undefined;
    const { data: plantSort } = usePlantSort(fieldPlantSortId);

    if (hideWhenEmpty && (history.isError || photoCount === 0)) {
        return null;
    }

    const stackedThumbnail = (
        <span
            className="relative flex size-full items-center justify-center overflow-hidden rounded-[0.625rem] transition-[scale] duration-160 ease-out group-hover:scale-106 group-focus-visible:scale-106 motion-reduce:transition-none"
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
                    'group relative inline-flex size-20 shrink-0 items-center justify-center rounded-xl p-0 transition-[box-shadow] duration-160 ease-out focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-lime-700 focus-visible:ring-offset-2 hover:cursor-zoom-in',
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
                    'group relative inline-flex size-11 min-h-11 shrink-0 items-center justify-center overflow-hidden rounded-xl p-0 shadow-sm ring-1 ring-black/10 transition-[box-shadow] duration-160 ease-out hover:cursor-zoom-in hover:shadow-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-lime-700 focus-visible:ring-offset-2',
                    className,
                )}
                aria-label={triggerLabel}
                data-raised-bed-photo-trigger={triggerPlacement}
                title={triggerLabel}
            >
                <RaisedBedPhotoThumbnail inTitle imageUrl={latestImageUrl} />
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
                    className="pointer-events-none absolute inset-1 rounded-[0.625rem] bg-white/30 opacity-0 transition-opacity duration-160 ease-out group-hover:opacity-100 group-focus-visible:opacity-100"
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

    const hasPhotos = photoCount > 0;
    const pendingPhotoRequests = plantPhotoOperation
        ? (history.data?.pages ?? [])
              .flatMap((page) => page.items)
              .filter(
                  (operation) =>
                      operation.entityTypeName === 'operation' &&
                      operation.entityId === plantPhotoOperation.id &&
                      operation.imageUrls.length === 0 &&
                      PENDING_PHOTO_REQUEST_STATUSES.has(operation.status),
              )
        : [];
    const isPhotoRequestInCart = Boolean(
        plantPhotoOperation &&
            cart?.items.some(
                (item) =>
                    item.entityTypeName === 'operation' &&
                    item.status === 'new' &&
                    item.entityId === plantPhotoOperation.id.toString() &&
                    item.gardenId === gardenId &&
                    item.raisedBedId === raisedBedId &&
                    item.positionIndex === positionIndex,
            ),
    );
    const hasPendingRequest =
        isPhotoRequestInCart || pendingPhotoRequests.length > 0;
    const photoPrice = plantPhotoOperation?.prices?.perOperation;

    // Where a request stands: waiting in the cart, or booked with a gardener.
    const statusTags = hasPendingRequest ? (
        <>
            {isPhotoRequestInCart && (
                <span
                    className={cx(
                        gameToneClassName,
                        gameTagClassName,
                        styles.statusTag,
                        photoRequestConfirmed && gamePopClassName,
                    )}
                    data-raised-bed-photo-status="cart"
                    data-tone="sunflower"
                    title="Zahtjev za fotografiju je u košari i još nije kupljen"
                >
                    U košari
                </span>
            )}
            {pendingPhotoRequests.slice(0, 2).map((operation) => {
                const scheduledLabel = getShortDateLabel(
                    operation.scheduledDate,
                );
                return (
                    <span
                        key={operation.id}
                        className={cx(
                            gameToneClassName,
                            gameTagClassName,
                            styles.statusTag,
                        )}
                        data-raised-bed-photo-status="scheduled"
                        data-tone="water"
                        title="Fotografija je zatražena i čeka vrtlara"
                    >
                        {scheduledLabel
                            ? `Zakazano · ${scheduledLabel}`
                            : 'Zakazano'}
                    </span>
                );
            })}
        </>
    ) : null;

    const requestAction = plantPhotoOperation ? (
        <OperationScheduleModal
            gardenId={gardenId}
            operation={plantPhotoOperation}
            onConfirm={async (scheduledDate, requestNote) => {
                const openingAtConfirm = albumOpening;
                await setShoppingCartItem.mutateAsync({
                    amount: 1,
                    entityId: plantPhotoOperation.id.toString(),
                    entityTypeName: plantPhotoOperation.entityType.name,
                    gardenId,
                    raisedBedId,
                    positionIndex,
                    additionalData: JSON.stringify({
                        ...(requestNote ? { requestNote } : {}),
                        scheduledDate: scheduledDate.toISOString(),
                    }),
                });
                setConfirmedInOpening(openingAtConfirm);
            }}
            positionIndex={positionIndex}
            raisedBedId={raisedBedId}
            trigger={
                <GameCandyButton
                    // A second request is fine, but no longer the main thing.
                    tone={hasPendingRequest ? 'cream' : 'grass'}
                    size={hasPhotos ? 'md' : 'lg'}
                    fullWidth={hasPhotos}
                    disabled={setShoppingCartItem.isPending}
                    startDecorator={
                        <Camera aria-hidden className="-my-1 size-7 shrink-0" />
                    }
                    endDecorator={
                        photoPrice ? (
                            <span
                                className={styles.price}
                                data-raised-bed-photo-price
                            >
                                {formatPrice(photoPrice)}
                            </span>
                        ) : undefined
                    }
                    data-raised-bed-photo-request
                >
                    Zatraži fotografiju
                </GameCandyButton>
            }
        />
    ) : null;

    // The empty album says what happens next for the request, if any.
    const emptyTitle =
        pendingPhotoRequests.length > 0
            ? 'Fotografija stiže'
            : 'Još nema fotografija';
    const emptyText =
        pendingPhotoRequests.length > 0
            ? 'Pojavit će se ovdje čim je vrtlar snimi.'
            : isPhotoRequestInCart
              ? 'Potvrdi zahtjev u košari i vrtlar će snimiti biljku.'
              : plantPhotoOperation
                ? 'Zatraži prvu i vrtlar će snimiti tvoju biljku.'
                : 'Ovdje stižu fotografije s radnji u gredici.';

    const entries = photoOperations.map((operation) => {
        const operationData =
            operation.entityTypeName === 'operation'
                ? operationDataById.get(operation.entityId)
                : undefined;
        const entryName =
            operationData?.information.label ?? operation.targetLabel;
        const showEntryName = !isGenericPhotoOperationName(entryName);
        const operationPositionIndex =
            positionIndex ??
            (operation.raisedBedFieldId
                ? fieldPositionById.get(operation.raisedBedFieldId)
                : undefined);
        const referenceDate = getOperationReferenceDate(operation);

        return {
            key: `${operation.entityTypeName}-${operation.id}`,
            name: showEntryName ? entryName : undefined,
            dateLabel: getDateLabel(referenceDate) ?? 'Fotografija',
            shortDateLabel: getShortDateLabel(referenceDate) ?? 'Foto',
            imageUrls: operation.imageUrls,
            imageAlt: showEntryName
                ? entryName
                : `${modalTitle} ${subjectName}`,
            notes: operation.completionNotes?.trim() || undefined,
            noteKey: operation.id,
            action: isLocalHudPreview ? undefined : (
                <RaisedBedDiaryAiAction
                    gardenId={gardenId}
                    raisedBedId={raisedBedId}
                    positionIndex={operationPositionIndex}
                    entryName={entryName}
                    imageUrls={operation.imageUrls}
                    referenceDate={referenceDate}
                    historyEntries={getAiHistoryForOperation({
                        imageUrls: operation.imageUrls,
                        entries: aiHistoryEntries,
                    })}
                />
            ),
        };
    });

    return (
        <GameModal
            title={modalTitle}
            className={cx(
                'overflow-x-hidden',
                hasPhotos ? 'md:max-w-3xl' : 'md:max-w-md',
            )}
            help={{
                label: 'O fotografijama',
                content: plantPhotoOperation
                    ? 'Fotografije snima vrtlar dok radi u gredici. Novu možeš i zatražiti: odaberi dan, potvrdi zahtjev u košari i vrtlar će snimiti biljku.'
                    : 'Fotografije snima vrtlar dok radi u gredici. Dodirni fotografiju za uvećani prikaz.',
            }}
            onOpenChange={(open) => {
                if (open) setAlbumOpening((opening) => opening + 1);
            }}
            trigger={trigger}
        >
            <div className={styles.body} data-raised-bed-photos-modal>
                {/* Rendered here so the whole card is one test surface;
                    `md:pr-20` leaves room for the help and close medallions. */}
                <GameModalHeader
                    className="md:pr-20"
                    title={modalTitle}
                    icon={<Camera />}
                    iconTone="water"
                    description={
                        <span className={styles.subject}>
                            {plantSort && (
                                <PlantOrSortImage
                                    plantSort={plantSort}
                                    alt=""
                                    width={24}
                                    height={24}
                                    className={styles.subjectArt}
                                />
                            )}
                            <span className={styles.subjectName}>
                                {subjectName}
                            </span>
                        </span>
                    }
                />
                {history.isError && (
                    <div
                        role="alert"
                        className={cx(gameToneClassName, styles.error)}
                        data-tone="ripe"
                    >
                        <span>
                            Došlo je do pogreške prilikom učitavanja
                            fotografija.
                        </span>
                        <GameCandyButton
                            tone="cream"
                            size="sm"
                            disabled={history.isFetching}
                            onClick={() => {
                                void history.refetch();
                            }}
                        >
                            Pokušaj ponovno
                        </GameCandyButton>
                    </div>
                )}
                {history.isLoading && (
                    <Spinner
                        loading
                        loadingLabel="Učitavanje fotografija..."
                        className="mx-auto my-8 flex items-center justify-center"
                    />
                )}
                {!history.isLoading && !history.isError && !hasPhotos && (
                    <div className={styles.empty} data-raised-bed-photos-empty>
                        <span aria-hidden className={styles.emptyArt}>
                            <span className={styles.emptyPolaroidBack} />
                            <span className={styles.emptyPolaroid}>
                                <span className={styles.emptySlot}>
                                    <Camera className={styles.emptyCamera} />
                                </span>
                            </span>
                        </span>
                        <p className={styles.emptyTitle}>{emptyTitle}</p>
                        <p className={styles.emptyText}>{emptyText}</p>
                        {statusTags && (
                            <div className={styles.tags}>{statusTags}</div>
                        )}
                        {requestAction && (
                            <div className={styles.emptyAction}>
                                {requestAction}
                            </div>
                        )}
                    </div>
                )}
                <RaisedBedPhotoAlbum
                    entries={entries}
                    aside={
                        <>
                            <div className={styles.tags}>
                                <span
                                    className={gameTagClassName}
                                    data-raised-bed-photo-total
                                >
                                    {getPhotoCountLabel(photoCount)}
                                </span>
                                {statusTags}
                            </div>
                            {history.hasNextPage && (
                                <GameCandyButton
                                    tone="cream"
                                    size="sm"
                                    fullWidth
                                    disabled={history.isFetchingNextPage}
                                    onClick={() => {
                                        void history.fetchNextPage();
                                    }}
                                >
                                    {history.isFetchingNextPage
                                        ? 'Učitavanje…'
                                        : 'Prikaži više'}
                                </GameCandyButton>
                            )}
                            {requestAction}
                        </>
                    }
                />
            </div>
        </GameModal>
    );
}
