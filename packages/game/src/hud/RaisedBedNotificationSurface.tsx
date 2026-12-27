'use client';

import type { OperationData } from '@gredice/client';
import {
    operationCanceledNotificationType,
    operationCompletedNotificationType,
} from '@gredice/js/notifications';
import { ImageViewer } from '@gredice/ui/ImageViewer';
import { OperationCategoryIcon } from '@gredice/ui/OperationImage';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { BlockOptionsMedallion } from '../blockOptions/BlockOptionsArt';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import { useDismissRaisedBedNotification } from '../hooks/useDismissRaisedBedNotification';
import { useOperationDefinitions } from '../hooks/useOperations';
import { useRaisedBedGardenNotifications } from '../hooks/useRaisedBedGardenNotifications';
import {
    groupRaisedBedGardenNotifications,
    type RaisedBedGardenNotification,
    raisedBedNotificationDisplayContent,
    type SelectedRaisedBedGardenNotification,
} from '../raisedBedNotifications';
import {
    gameHoverWiggleClassName,
    gameSwapClassName,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { useRaisedBedCloseupParams } from '../useUrlState';
import {
    getRaisedBedNotificationCloseup,
    navigateNotificationLink,
    resolveRaisedBedNotificationHref,
} from './notificationNavigation';
import { OperationArtwork } from './raisedBed/shared/OperationArtwork';
import { useRaisedBedNotificationGallery } from './useRaisedBedNotificationGallery';

export type RaisedBedNotificationSurfaceGarden = Pick<
    CurrentGarden,
    'id' | 'raisedBeds'
>;

export type RaisedBedNotificationViewerImage = {
    alt: string;
    src: string;
};

function isOperationNotification(notification: RaisedBedGardenNotification) {
    return (
        notification.type === operationCompletedNotificationType ||
        notification.type === operationCanceledNotificationType
    );
}

export type RaisedBedNotificationBubbleProps = {
    notifications: readonly SelectedRaisedBedGardenNotification[];
    operations?: readonly OperationData[];
    onDismiss: (notification: SelectedRaisedBedGardenNotification) => void;
    onOpen: (notification: SelectedRaisedBedGardenNotification) => void;
    onOpenImage: (
        notification: SelectedRaisedBedGardenNotification,
        imageUrl: string,
    ) => void;
};

export function RaisedBedNotificationBubbleContent({
    notifications,
    operations,
    onDismiss,
    onOpen,
    onOpenImage,
}: RaisedBedNotificationBubbleProps) {
    const gallery = useRaisedBedNotificationGallery(notifications);
    const { notification } = gallery;
    const [failedMediaUrls, setFailedMediaUrls] = useState<string[]>([]);
    const [firstNotificationId] = useState(notification?.id);
    if (!notification) return null;

    const multiple = notifications.length > 1;
    // Keep the indicator clear of both arrow targets on narrow screens.
    const showDots = notifications.length <= 12;
    const isOperation = isOperationNotification(notification);
    const operation = isOperation
        ? operations?.find(
              ({ id }) => id === notification.metadata.operationEntityId,
          )
        : undefined;
    const imageUrl = notification.imageUrl?.trim();
    const iconUrl = notification.iconUrl?.trim();
    const photo =
        imageUrl && !failedMediaUrls.includes(imageUrl) ? imageUrl : null;
    const icon = iconUrl && !failedMediaUrls.includes(iconUrl) ? iconUrl : null;
    const mediaUrl = photo ?? (isOperation ? null : icon);
    const actionLabel = `Otvori obavijest za gredicu: ${notification.header}`;
    const dismissLabel = `Odbaci obavijest: ${notification.header}`;
    const content = raisedBedNotificationDisplayContent(notification.content);
    // After a step or a dismissal the next item slides in from the side it
    // came from; the card itself keeps its place and size.
    const swapClassName =
        gallery.stepped || notification.id !== firstNotificationId
            ? gameSwapClassName
            : undefined;
    const showContent = content && content !== notification.header.trim();

    function handleOpen() {
        if (photo) onOpenImage(notification, photo);
        else onOpen(notification);
    }

    const artwork = isOperation ? (
        <GameMedallion
            size="sm"
            tone={
                notification.type === operationCanceledNotificationType
                    ? 'ripe'
                    : 'grass'
            }
            data-notification-operation
        >
            {icon ? (
                // biome-ignore lint/performance/noImgElement: This URL comes from the authenticated notification.
                <img
                    alt=""
                    draggable={false}
                    src={icon}
                    onError={() =>
                        setFailedMediaUrls((urls) => [...urls, icon])
                    }
                />
            ) : operation ? (
                <OperationArtwork operation={operation} size={26} />
            ) : (
                <OperationCategoryIcon variant="game" />
            )}
        </GameMedallion>
    ) : null;

    return (
        <section
            {...gallery.cardProps}
            aria-label="Obavijesti za gredicu"
            className={cx(
                gameCardClassName,
                'relative overflow-visible text-sm leading-snug',
                multiple ? 'touch-none select-none' : 'touch-manipulation',
                mediaUrl && !multiple ? 'w-28' : 'w-60 max-w-[80vw]',
            )}
            data-raised-bed-notification-bubble
            data-notification-id={notification.id}
            data-notification-kind={notification.kind}
        >
            <button
                type="button"
                aria-label={actionLabel}
                className={cx(
                    'relative block min-h-11 w-full cursor-pointer overflow-hidden rounded-[19px] p-0 text-left text-inherit focus-visible:outline-3 focus-visible:outline-primary',
                    multiple &&
                        'h-24 rounded-b-none [@media(max-height:740px)]:h-20',
                    mediaUrl && !multiple && 'h-[71px]',
                )}
                onClick={handleOpen}
            >
                {mediaUrl ? (
                    <>
                        {/** biome-ignore lint/performance/noImgElement: Notification media uses runtime URLs from the authenticated API. */}
                        <img
                            key={`${notification.id}-${mediaUrl}`}
                            alt={notification.header}
                            className={cx(
                                'size-full object-cover',
                                swapClassName,
                            )}
                            data-motion-direction={gallery.direction}
                            data-raised-bed-notification-image
                            draggable={false}
                            onError={() =>
                                setFailedMediaUrls((urls) => [
                                    ...urls,
                                    mediaUrl,
                                ])
                            }
                            src={mediaUrl}
                        />
                        {artwork ? (
                            <span className="absolute bottom-2 left-2">
                                {artwork}
                            </span>
                        ) : null}
                    </>
                ) : (
                    <span
                        key={notification.id}
                        className={cx(
                            'block px-3',
                            swapClassName,
                            multiple
                                ? 'pt-1.5 pb-0.5'
                                : 'py-2 [@media(max-height:740px)]:py-1.5',
                        )}
                        data-motion-direction={gallery.direction}
                    >
                        <span className="flex min-h-7 items-center gap-1.5 pr-5">
                            {artwork}
                            <span className="line-clamp-2 min-w-0 break-words font-extrabold leading-tight">
                                {notification.header}
                            </span>
                        </span>
                        {showContent ? (
                            <span
                                className={cx(
                                    'mt-1 line-clamp-3 break-words text-xs font-medium text-foreground/75',
                                    multiple &&
                                        '[@media(max-height:740px)]:line-clamp-2',
                                )}
                            >
                                {content}
                            </span>
                        ) : null}
                    </span>
                )}
            </button>
            <button
                type="button"
                aria-label={dismissLabel}
                title="Odbaci"
                className="absolute -right-4 -top-4 grid size-11 cursor-pointer place-items-center focus-visible:rounded-full focus-visible:outline-3 focus-visible:outline-primary"
                data-raised-bed-notification-dismiss
                onClick={() => onDismiss(notification)}
            >
                <span className={cx('grid', gameHoverWiggleClassName)}>
                    <BlockOptionsMedallion art="cancel" size="sm" />
                </span>
            </button>
            {multiple ? (
                <div className="relative flex h-6 items-center justify-center">
                    <GameMedallionButton
                        className="absolute! -left-7 top-1/2 size-11 -translate-y-1/2"
                        icon={
                            <span className="text-xl font-extrabold leading-none">
                                ‹
                            </span>
                        }
                        label="Prethodna obavijest"
                        size="xs"
                        onClick={gallery.previous}
                    />
                    <span
                        className="flex items-center gap-1.5"
                        data-notification-progress={showDots ? 'dots' : 'bar'}
                    >
                        {showDots ? (
                            <span className="relative flex h-2 items-center gap-1.5 pr-3.5">
                                {/* Dots after the selection make room for the wider marker. */}
                                {notifications.map(({ id }, index) => (
                                    <span
                                        key={id}
                                        aria-current={
                                            index === gallery.index
                                                ? 'step'
                                                : undefined
                                        }
                                        className={cx(
                                            'size-1.5 rounded-full bg-foreground/30 transition-transform duration-200 ease-out motion-reduce:transition-none',
                                            index > gallery.index &&
                                                'translate-x-3.5',
                                        )}
                                    />
                                ))}
                                <span
                                    aria-hidden
                                    data-notification-marker
                                    className="absolute left-0 h-2 w-5 rounded-full bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
                                    style={{
                                        // One dot and one gap per step.
                                        transform: `translateX(${gallery.index * 0.75}rem)`,
                                    }}
                                />
                            </span>
                        ) : (
                            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-foreground/20">
                                <span
                                    data-notification-marker
                                    className="block h-full rounded-full bg-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
                                    style={{
                                        // Start with a visible cap and advance on every step, even in a long gallery.
                                        width: `calc(0.375rem + (100% - 0.375rem) * ${gallery.index / (notifications.length - 1)})`,
                                    }}
                                />
                            </span>
                        )}
                        <span
                            aria-live="polite"
                            aria-atomic="true"
                            className={
                                showDots
                                    ? 'sr-only'
                                    : 'text-xs font-extrabold tabular-nums'
                            }
                        >
                            {gallery.index + 1} / {notifications.length}
                            <span className="sr-only">
                                {' '}
                                {notification.header}
                            </span>
                        </span>
                    </span>
                    <GameMedallionButton
                        className="absolute! -right-7 top-1/2 size-11 -translate-y-1/2"
                        icon={
                            <span className="text-xl font-extrabold leading-none">
                                ›
                            </span>
                        }
                        label="Sljedeća obavijest"
                        size="xs"
                        onClick={gallery.next}
                    />
                </div>
            ) : null}
            {/* The tail opens out of the rim: only its two sides are drawn,
                and the drawing is cut at the rim's inner edge, so the face
                flows into the tail and the rim turns into its sides. */}
            <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-full h-3 w-[26px] -translate-x-1/2 overflow-hidden"
                data-raised-bed-notification-arrow
                viewBox="-13 0 26 12"
            >
                <path
                    className="fill-background stroke-tertiary"
                    d="M-14 -4L0 10L14 -4"
                    strokeLinejoin="round"
                    strokeWidth={3.5}
                />
            </svg>
        </section>
    );
}

export function RaisedBedNotificationImageViewer({
    image,
    onClose,
}: {
    image: RaisedBedNotificationViewerImage | null;
    onClose: () => void;
}) {
    return image ? (
        <ImageViewer
            alt={image.alt}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
            open
            showPreview={false}
            src={image.src}
        />
    ) : null;
}

export function useRaisedBedNotificationSurface(
    garden: RaisedBedNotificationSurfaceGarden | null | undefined,
) {
    const router = useRouter();
    const [, setRaisedBedCloseupParams] = useRaisedBedCloseupParams();
    const { track } = useGameAnalytics();
    const notificationSurfaceUnavailable = useGameState(
        (state) => state.isMock || state.localSandboxStorageKey !== null,
    );
    const notificationSurfaceEnabled = !notificationSurfaceUnavailable;
    const notificationsQuery = useRaisedBedGardenNotifications(
        notificationSurfaceEnabled ? garden?.id : undefined,
    );
    const dismissRaisedBedNotification = useDismissRaisedBedNotification();
    const [viewerImage, setViewerImage] =
        useState<RaisedBedNotificationViewerImage | null>(null);
    const groups = useMemo(
        () =>
            garden && notificationSurfaceEnabled
                ? groupRaisedBedGardenNotifications({
                      gardenId: garden.id,
                      notifications: notificationsQuery.data ?? [],
                      raisedBedIds: garden.raisedBeds.map(
                          (raisedBed) => raisedBed.id,
                      ),
                  })
                : [],
        [garden, notificationSurfaceEnabled, notificationsQuery.data],
    );

    const { data: operations } = useOperationDefinitions({
        enabled: groups.some(({ notifications }) =>
            notifications.some(isOperationNotification),
        ),
    });

    const openNotification = useCallback(
        async (notification: SelectedRaisedBedGardenNotification) => {
            const raisedBed = garden?.raisedBeds.find(
                (candidate) => candidate.id === notification.raisedBedId,
            );
            const isOperation = isOperationNotification(notification);
            const href = resolveRaisedBedNotificationHref({
                currentOrigin: window.location.origin,
                fieldTab: isOperation ? 'diary' : undefined,
                linkUrl: notification.linkUrl,
                raisedBedName: raisedBed?.name,
            });
            if (!href || !garden) {
                return;
            }

            const closeup = raisedBed?.name
                ? getRaisedBedNotificationCloseup(
                      href,
                      window.location.origin,
                      raisedBed.name,
                  )
                : null;
            if (closeup) {
                await setRaisedBedCloseupParams({
                    ...closeup,
                    'gredica-id': notification.raisedBedId,
                    'gredica-kartica':
                        isOperation && closeup.polje === null ? 'diary' : null,
                });
            }
            try {
                await dismissRaisedBedNotification.mutateAsync({
                    gardenId: garden.id,
                    notificationId: notification.id,
                    scope: 'selected',
                });
            } catch {
                // A failed read receipt must not block opening a bed.
                if (!closeup) return;
            }

            track('game_raised_bed_notification_opened', {
                has_link: true,
                notification_id: notification.id,
                notification_kind: notification.kind,
                raised_bed_id: notification.raisedBedId,
            });
            if (!closeup) {
                navigateNotificationLink({
                    assign: (url) => window.location.assign(url),
                    currentOrigin: window.location.origin,
                    href,
                    push: (url) => router.push(url as Route),
                });
            }
        },
        [
            dismissRaisedBedNotification,
            garden,
            router,
            setRaisedBedCloseupParams,
            track,
        ],
    );

    const openImageNotification = useCallback(
        (
            notification: SelectedRaisedBedGardenNotification,
            imageUrl: string,
        ) => {
            if (!garden) return;

            setViewerImage({ alt: notification.header, src: imageUrl });
            track('game_raised_bed_notification_opened', {
                has_link: false,
                notification_id: notification.id,
                notification_kind: notification.kind,
                raised_bed_id: notification.raisedBedId,
            });
            void dismissRaisedBedNotification
                .mutateAsync({
                    gardenId: garden.id,
                    notificationId: notification.id,
                    scope: 'selected',
                })
                .catch(() => undefined);
        },
        [dismissRaisedBedNotification, garden, track],
    );

    const dismissNotification = useCallback(
        (notification: SelectedRaisedBedGardenNotification) => {
            if (!garden) return;

            track('game_raised_bed_notification_dismissed', {
                notification_id: notification.id,
                notification_kind: notification.kind,
                raised_bed_id: notification.raisedBedId,
            });
            void dismissRaisedBedNotification
                .mutateAsync({
                    gardenId: garden.id,
                    notificationId: notification.id,
                    scope: 'selected',
                })
                .catch(() => undefined);
        },
        [dismissRaisedBedNotification, garden, track],
    );

    return {
        closeImageViewer: () => setViewerImage(null),
        dismissNotification,
        groups,
        operations,
        openImageNotification,
        openNotification,
        viewerImage,
    };
}
