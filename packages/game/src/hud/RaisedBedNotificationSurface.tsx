'use client';

import {
    operationCanceledNotificationType,
    operationCompletedNotificationType,
} from '@gredice/js/notifications';
import { ImageViewer } from '@gredice/ui/ImageViewer';
import { Close } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import {
    type MouseEvent,
    type PointerEvent,
    useCallback,
    useMemo,
    useState,
} from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import { useDismissRaisedBedNotification } from '../hooks/useDismissRaisedBedNotification';
import { useRaisedBedGardenNotifications } from '../hooks/useRaisedBedGardenNotifications';
import {
    type RaisedBedGardenNotification,
    raisedBedNotificationDisplayContent,
    selectRaisedBedGardenNotifications,
} from '../raisedBedNotifications';
import { useGameState } from '../useGameState';
import { useRaisedBedCloseupParams } from '../useUrlState';
import {
    getRaisedBedNotificationCloseup,
    navigateNotificationLink,
    resolveRaisedBedNotificationHref,
} from './notificationNavigation';

export type RaisedBedNotificationSurfaceGarden = Pick<
    CurrentGarden,
    'id' | 'raisedBeds'
>;

export type SelectedRaisedBedGardenNotification = ReturnType<
    typeof selectRaisedBedGardenNotifications
>[number];

export type RaisedBedNotificationViewerImage = {
    alt: string;
    src: string;
};

function notificationMediaUrls(notification: RaisedBedGardenNotification) {
    return [notification.imageUrl, notification.iconUrl].flatMap((url) => {
        const normalizedUrl = url?.trim();
        return normalizedUrl ? [normalizedUrl] : [];
    });
}

export function RaisedBedNotificationBubbleContent({
    notification,
    onDismiss,
    onOpen,
    onOpenImage,
}: {
    notification: SelectedRaisedBedGardenNotification;
    onDismiss: (notification: SelectedRaisedBedGardenNotification) => void;
    onOpen: (notification: SelectedRaisedBedGardenNotification) => void;
    onOpenImage: (
        notification: SelectedRaisedBedGardenNotification,
        imageUrl: string,
    ) => void;
}) {
    const [failedMediaUrls, setFailedMediaUrls] = useState<string[]>([]);
    const mediaUrl = notificationMediaUrls(notification).find(
        (url) => !failedMediaUrls.includes(url),
    );
    const showMedia = Boolean(mediaUrl);
    const actionLabel = `Otvori obavijest za gredicu: ${notification.header}`;
    const dismissLabel = `Odbaci obavijest: ${notification.header}`;
    const notificationImageUrl = notification.imageUrl?.trim();
    const opensImageViewer =
        Boolean(mediaUrl) && mediaUrl === notificationImageUrl;
    const content = raisedBedNotificationDisplayContent(notification.content);
    const showContent = content && content !== notification.header.trim();

    function stopPointerEvent(event: PointerEvent<HTMLButtonElement>) {
        event.stopPropagation();
    }

    function handleOpen(event: MouseEvent<HTMLButtonElement>) {
        event.stopPropagation();
        if (mediaUrl && opensImageViewer) {
            onOpenImage(notification, mediaUrl);
        } else {
            onOpen(notification);
        }
    }

    function handleDismiss(event: MouseEvent<HTMLButtonElement>) {
        event.stopPropagation();
        onDismiss(notification);
    }

    // A small cream card with the thick rim, hanging from its bed by a tail.
    return (
        <div
            aria-live="polite"
            className={cx(
                'group relative block overflow-visible rounded-2xl border-[3px] border-b-[5px] border-tertiary bg-background p-0 text-sm leading-snug text-foreground shadow-[0_8px_18px_rgb(42_27_15_/_0.22)] transition-transform hover:scale-105 motion-reduce:transition-none motion-reduce:hover:scale-100',
                showMedia ? 'h-20 w-28' : 'w-60 max-w-[80vw]',
            )}
            data-raised-bed-notification-bubble
            data-notification-id={notification.id}
            data-notification-kind={notification.kind}
        >
            <button
                type="button"
                aria-label={actionLabel}
                className={cx(
                    'block size-full touch-manipulation overflow-hidden rounded-[0.8125rem] p-0 text-inherit focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#4c9a1d] focus-visible:ring-offset-2',
                    showMedia ? 'text-center' : 'text-left',
                )}
                onClick={handleOpen}
                onPointerDown={stopPointerEvent}
                onPointerUp={stopPointerEvent}
            >
                {showMedia ? (
                    <span className="block size-full overflow-hidden">
                        {/** biome-ignore lint/performance/noImgElement: Notification media uses runtime URLs from the authenticated API. */}
                        <img
                            alt={notification.header}
                            className="size-full object-cover"
                            data-raised-bed-notification-image
                            draggable={false}
                            onError={() => {
                                if (mediaUrl) {
                                    setFailedMediaUrls((current) =>
                                        current.includes(mediaUrl)
                                            ? current
                                            : [...current, mediaUrl],
                                    );
                                }
                            }}
                            src={mediaUrl}
                        />
                    </span>
                ) : (
                    <span className="block px-3 py-2.5 pr-9">
                        <span className="line-clamp-2 break-words font-extrabold">
                            {notification.header}
                        </span>
                        {showContent ? (
                            <span className="mt-1 line-clamp-3 break-words text-xs font-medium text-foreground/75">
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
                className="absolute right-1 top-1 z-10 inline-flex size-6 touch-manipulation items-center justify-center rounded-full border-2 border-tertiary bg-background p-0 text-foreground shadow-[0_2px_0_rgb(42_27_15_/_0.25)] transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#4c9a1d] focus-visible:ring-offset-1"
                data-raised-bed-notification-dismiss
                onClick={handleDismiss}
                onPointerDown={stopPointerEvent}
                onPointerUp={stopPointerEvent}
            >
                <Close className="size-3.5" strokeWidth={3} />
            </button>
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
        </div>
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
    const selectedNotifications = useMemo(
        () =>
            garden && notificationSurfaceEnabled
                ? selectRaisedBedGardenNotifications({
                      gardenId: garden.id,
                      notifications: notificationsQuery.data ?? [],
                      raisedBedIds: garden.raisedBeds.map(
                          (raisedBed) => raisedBed.id,
                      ),
                  })
                : [],
        [garden, notificationSurfaceEnabled, notificationsQuery.data],
    );

    const openNotification = useCallback(
        async (notification: SelectedRaisedBedGardenNotification) => {
            const raisedBed = garden?.raisedBeds.find(
                (candidate) => candidate.id === notification.raisedBedId,
            );
            const isOperation =
                notification.type === operationCompletedNotificationType ||
                notification.type === operationCanceledNotificationType;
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
                    scope: 'raised_bed_images',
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
        notifications: selectedNotifications,
        openImageNotification,
        openNotification,
        viewerImage,
    };
}
