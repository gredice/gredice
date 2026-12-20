import { getRaisedBedCloseupUrl } from '@gredice/js/urls';
import { Alert } from '@gredice/ui/Alert';
import { GameRaisedBedIcon as RaisedBedIcon } from '@gredice/ui/GameIcons';
import { ImageViewer } from '@gredice/ui/ImageViewer';
import { Check } from '@gredice/ui/icons';
import { List } from '@gredice/ui/List';
import { ListItem } from '@gredice/ui/ListItem';
import { Markdown } from '@gredice/ui/Markdown';
import { Row } from '@gredice/ui/Row';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useNotifications } from '../hooks/useNotifications';
import { readReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useSetNotificationRead } from '../hooks/useSetNotificationRead';
import {
    gameRiseEachClassName,
    gameRiseInClassName,
} from '../shared-ui/game-motion';
import { gameToneClassName } from '../shared-ui/game-pieces/GamePieces';
import { NoNotificationsPlaceholder } from '../shared-ui/NoNotificationsPlaceholder';
import { navigateNotificationLink } from './notificationNavigation';

interface NotificationProps {
    read?: boolean;
    short?: boolean;
    unreadOnly?: boolean;
    onNotificationSelected?: () => void;
}

type NotificationListItemProps = {
    notification: {
        id: string;
        header: string;
        content: string;
        iconUrl: string | null;
        linkUrl: string | null;
        imageUrl: string | null;
        readAt: Date | null;
        timestamp: Date;
        raisedBedId: number | null;
    };
    onNotificationSelected?: () => void;
};

function NotificationListItem({
    notification,
    onNotificationSelected,
}: NotificationListItemProps) {
    const router = useRouter();
    const { id, header, content, linkUrl, readAt, timestamp, raisedBedId } =
        notification;
    const { track } = useGameAnalytics();
    const setNotificationRead = useSetNotificationRead();
    const { data: currentGarden } = useCurrentGarden();

    const raisedBed = useMemo(() => {
        if (!raisedBedId || !currentGarden) {
            return undefined;
        }
        return currentGarden.raisedBeds.find((bed) => bed.id === raisedBedId);
    }, [raisedBedId, currentGarden]);

    // TODO: Remove this backward compatibility code after December 9, 2026
    // This generates the raised bed closeup URL from raisedBedId if linkUrl is not present
    // After all notifications have been migrated to include linkUrl, this can be removed
    const computedLinkUrl = useMemo(() => {
        if (linkUrl) {
            return linkUrl;
        }

        // Backward compatibility: generate URL from raisedBedId if linkUrl is missing
        if (raisedBed?.name) {
            return getRaisedBedCloseupUrl(raisedBed.name);
        }

        return '#';
    }, [linkUrl, raisedBed]);

    const isRead = Boolean(readAt);
    const readToggleLabel = isRead
        ? 'Označi kao nepročitano'
        : 'Označi kao pročitano';

    function handleSetNotificationRead() {
        track('game_notification_read_toggled', {
            has_link: computedLinkUrl !== '#',
            notification_id: id,
            raised_bed_id: raisedBedId,
            read: !isRead,
        });
        setNotificationRead.mutate({
            id,
            read: !readAt,
            readWhere: 'game',
        });
    }

    function handleNotificationSelected() {
        track('game_notification_opened', {
            has_link: computedLinkUrl !== '#',
            notification_id: id,
            raised_bed_id: raisedBedId,
            was_read: isRead,
        });

        if (!readAt) {
            setNotificationRead.mutate({
                id,
                read: true,
                readWhere: 'game',
            });
        }

        if (computedLinkUrl !== '#') {
            navigateNotificationLink({
                assign: (url) => window.location.assign(url),
                currentOrigin: window.location.origin,
                href: computedLinkUrl,
                push: (url) => router.push(url as Route),
            });
        }

        onNotificationSelected?.();
    }

    return (
        <div className="relative">
            <ListItem
                nodeId={id}
                onSelected={handleNotificationSelected}
                className="rounded-none p-4"
                label={
                    <Row spacing={4}>
                        {notification.iconUrl ? (
                            <Image
                                src={notification.iconUrl}
                                alt={header}
                                width={80}
                                height={80}
                                className="w-20 h-20 object-cover rounded"
                            />
                        ) : (
                            notification.imageUrl && (
                                <ImageViewer
                                    src={notification.imageUrl}
                                    alt={header}
                                    previewWidth={80}
                                    previewHeight={80}
                                    previewAs="div"
                                />
                            )
                        )}
                        <Stack>
                            <Typography
                                level="body2"
                                className="mr-3 font-extrabold"
                            >
                                {header}
                            </Typography>
                            <div className="font-normal -my-1">
                                <Markdown>{content}</Markdown>
                            </div>
                            <Typography
                                level="body3"
                                className="mr-3 font-semibold text-muted-foreground"
                                title={timestamp.toLocaleString('hr-HR')}
                            >
                                {`${timestamp.toLocaleDateString('hr-HR', { day: 'numeric', month: 'long', year: 'numeric' })}`}
                            </Typography>
                        </Stack>
                    </Row>
                }
            />
            <button
                type="button"
                aria-label={readToggleLabel}
                title={readToggleLabel}
                className={cx(
                    gameToneClassName,
                    "absolute top-2.5 right-2 size-4 rounded-full outline-2 outline-offset-2 hover:outline focus-visible:outline group before:absolute before:-inset-3 before:rounded-full before:content-['']",
                    isRead
                        ? 'border-2 border-tertiary'
                        : 'bg-(--tone-rim) shadow-[0_2px_0_rgb(6_43_68/0.35)]',
                )}
                data-tone="water"
                onClick={handleSetNotificationRead}
            >
                {!isRead && (
                    <Check className="size-4 shrink-0 hidden group-hover:block text-white" />
                )}
            </button>
            {raisedBed?.physicalId && (
                <div
                    className="pointer-events-none absolute bottom-2 right-2 text-muted-foreground"
                    title={`Gredica ${raisedBed.physicalId}`}
                >
                    <RaisedBedIcon
                        physicalId={raisedBed.physicalId}
                        className="size-5"
                    />
                </div>
            )}
        </div>
    );
}

type ListedNotification = NotificationListItemProps['notification'];

type NotificationRow = {
    notification: ListedNotification;
    leaving: boolean;
};

/** A read row fades, then its room closes: 140 ms + 200 ms. */
const rowLeaveMs = 340;

/**
 * The rows to draw: the current notifications in order, plus the ones that
 * just dropped out of the list (read in the unread view), kept where they
 * were while they fade and close their gap.
 */
function reconcileRows(
    rows: NotificationRow[],
    notifications: ListedNotification[],
): NotificationRow[] {
    const incoming = new Set(notifications.map(({ id }) => id));
    const next: NotificationRow[] = notifications.map((notification) => ({
        notification,
        leaving: false,
    }));
    rows.forEach((row, index) => {
        if (incoming.has(row.notification.id)) return;
        next.splice(Math.min(index, next.length), 0, {
            notification: row.notification,
            leaving: true,
        });
    });
    return next;
}

function readListedNotifications(
    notifications: ListedNotification[] | undefined,
    unreadOnly: boolean | undefined,
) {
    if (!notifications) return [];
    return unreadOnly
        ? notifications.filter((notification) => !notification.readAt)
        : notifications;
}

function useLeavingRows(
    notifications: ListedNotification[] | undefined,
    unreadOnly: boolean | undefined,
) {
    // Compared by the fetched list, which keeps its identity between
    // renders. The filtered list is a new array every time, so comparing
    // that would set state on every render.
    const [source, setSource] = useState(notifications);
    const [sourceUnreadOnly, setSourceUnreadOnly] = useState(unreadOnly);
    const [rows, setRows] = useState<NotificationRow[]>(() =>
        readListedNotifications(notifications, unreadOnly).map(
            (notification) => ({ notification, leaving: false }),
        ),
    );
    if (source !== notifications || sourceUnreadOnly !== unreadOnly) {
        setSource(notifications);
        setSourceUnreadOnly(unreadOnly);
        setRows(
            reconcileRows(
                rows,
                readListedNotifications(notifications, unreadOnly),
            ),
        );
    }

    // Restarts when another row starts leaving, so each row gets its whole
    // exit. A row that already closed waits unseen for the last one.
    const leavingIds = rows
        .filter((row) => row.leaving)
        .map((row) => row.notification.id)
        .join(' ');
    useEffect(() => {
        if (!leavingIds) return;
        const timeoutId = window.setTimeout(
            () => setRows((current) => current.filter((row) => !row.leaving)),
            readReducedMotion() ? 100 : rowLeaveMs,
        );
        return () => window.clearTimeout(timeoutId);
    }, [leavingIds]);

    return rows;
}

export function NotificationList({
    onNotificationSelected,
    read,
    short,
    unreadOnly,
}: NotificationProps) {
    const { data: currentUser } = useCurrentUser();
    const {
        data: notifications,
        error,
        isLoading,
    } = useNotifications(currentUser?.id, read, short ? 10 : 100);
    const rows = useLeavingRows(notifications, unreadOnly);
    if (isLoading) {
        return (
            <Stack
                aria-busy="true"
                aria-label="Učitavanje obavijesti"
                spacing={2}
            >
                {[...Array(3)].map((_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: Allowed, skeleton
                    <Stack key={i} spacing={2} className="p-4">
                        <Skeleton className="h-5 w-2/3 motion-reduce:animate-none" />
                        <Skeleton className="h-12 w-full motion-reduce:animate-none" />
                        <Skeleton className="h-5 w-20 motion-reduce:animate-none" />
                    </Stack>
                ))}
            </Stack>
        );
    }

    if (error) {
        return (
            <Alert color="danger">
                <Typography level="body2">
                    Došlo je do greške prilikom učitavanja obavijesti.
                </Typography>
            </Alert>
        );
    }

    if (!rows.length) {
        return (
            <div className={gameRiseInClassName}>
                <NoNotificationsPlaceholder />
            </div>
        );
    }

    // Rows rise in when the list arrives; a row that is read in the unread
    // view fades and its gap closes, so the rows below glide up.
    return (
        <List
            variant="outlined"
            className={cx('border-none', gameRiseEachClassName)}
        >
            {rows.map(({ leaving, notification }) => (
                <div
                    aria-hidden={leaving || undefined}
                    className={cx(
                        'grid transition-[grid-template-rows,opacity] ease-out motion-reduce:transition-none',
                        leaving
                            ? 'pointer-events-none grid-rows-[0fr] opacity-0 duration-200'
                            : 'grid-rows-[1fr] duration-150',
                    )}
                    data-notification-row-leaving={leaving || undefined}
                    inert={leaving || undefined}
                    key={notification.id}
                >
                    <div
                        className={cx('min-h-0', leaving && 'overflow-hidden')}
                    >
                        <NotificationListItem
                            notification={notification}
                            onNotificationSelected={onNotificationSelected}
                        />
                    </div>
                </div>
            ))}
        </List>
    );
}
