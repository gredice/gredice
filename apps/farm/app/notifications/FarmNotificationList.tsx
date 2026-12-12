'use client';

import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Inbox, Settings } from '@gredice/ui/icons';
import { Markdown } from '@gredice/ui/Markdown';
import { Modal } from '@gredice/ui/Modal';
import { Row } from '@gredice/ui/Row';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { FarmViewPicker } from '../../components/FarmViewPicker';
import { FarmNotificationListItem } from './FarmNotificationListItem';
import type { FarmNotificationNavigationTarget } from './notificationLinks';
import type {
    FarmNotification,
    FarmNotificationsFilter,
} from './notificationTypes';

interface FarmNotificationListProps {
    filter: FarmNotificationsFilter;
    isError?: boolean;
    actionError?: boolean;
    olderError?: boolean;
    loadingOlder?: boolean;
    onLoadOlder?: () => void;
    isLoading?: boolean;
    markAllPending?: boolean;
    notifications: FarmNotification[];
    onFilterChange: (filter: FarmNotificationsFilter) => void;
    onMarkAllRead: (notificationIds: string[]) => void;
    onNotificationOpen: (
        notification: FarmNotification,
        target: FarmNotificationNavigationTarget | null,
    ) => void;
    onNotificationReadChange: (
        notification: FarmNotification,
        read: boolean,
    ) => void;
    onRetry?: () => void;
    readPendingIds?: ReadonlySet<string>;
}

export function filterFarmNotifications(
    notifications: FarmNotification[],
    filter: FarmNotificationsFilter,
) {
    if (filter === 'all') {
        return notifications;
    }

    return notifications.filter((notification) => !notification.readAt);
}

export function setFarmNotificationReadState(
    notifications: FarmNotification[],
    id: string,
    read: boolean,
    readAt = new Date(),
) {
    return notifications.map((notification) =>
        notification.id === id
            ? {
                  ...notification,
                  readAt: read ? readAt : null,
              }
            : notification,
    );
}

export function setFarmNotificationsReadState(
    notifications: FarmNotification[],
    ids: string[],
    readAt = new Date(),
) {
    const idSet = new Set(ids);
    return notifications.map((notification) =>
        idSet.has(notification.id)
            ? {
                  ...notification,
                  readAt,
              }
            : notification,
    );
}

function FarmNotificationSkeletons() {
    return (
        <Stack spacing={0} aria-hidden="true" className="farm-list">
            {[0, 1, 2].map((item) => (
                <div key={item} className="p-4">
                    <Row spacing={3} className="items-start">
                        <Skeleton className="size-14 shrink-0 sm:size-16" />
                        <Stack spacing={2} className="min-w-0 flex-1">
                            <Skeleton className="h-5 w-2/3" />
                            <Skeleton className="h-12 w-full" />
                            <Skeleton className="h-4 w-32" />
                        </Stack>
                    </Row>
                </div>
            ))}
        </Stack>
    );
}

function EmptyNotificationsState({
    filter,
    onShowAll,
}: {
    filter: FarmNotificationsFilter;
    onShowAll: () => void;
}) {
    return (
        <Stack
            spacing={3}
            alignItems="center"
            className="farm-panel px-4 py-12 text-center"
        >
            <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Inbox className="size-6" />
            </span>
            <Stack spacing={1}>
                <Typography semiBold>
                    {filter === 'unread'
                        ? 'Nema nepročitanih obavijesti.'
                        : 'Nema obavijesti.'}
                </Typography>
            </Stack>
            {filter === 'unread' && (
                <Button
                    variant="outlined"
                    size="lg"
                    className="rounded-xl"
                    onClick={onShowAll}
                >
                    Prikaži sve
                </Button>
            )}
        </Stack>
    );
}

export function FarmNotificationList({
    filter,
    isError,
    actionError,
    olderError,
    loadingOlder,
    onLoadOlder,
    isLoading,
    markAllPending,
    notifications,
    onFilterChange,
    onMarkAllRead,
    onNotificationOpen,
    onNotificationReadChange,
    onRetry,
    readPendingIds,
}: FarmNotificationListProps) {
    const visibleNotifications = filterFarmNotifications(notifications, filter);
    const unreadNotificationIds = notifications
        .filter((notification) => !notification.readAt)
        .map((notification) => notification.id);
    const [opened, setOpened] = useState<FarmNotification | null>(null);
    const count = unreadNotificationIds.length;
    return (
        <div className="space-y-4">
            <FarmPageHeader
                title="Obavijesti"
                subtitle={
                    !isError && !isLoading ? (
                        <>
                            Nepročitane · {count}
                            {onLoadOlder && filter === 'unread' ? '+' : ''}
                        </>
                    ) : undefined
                }
                actions={
                    <>
                        <Button
                            className="size-11 rounded-xl p-0"
                            variant="plain"
                            title="Postavke obavijesti"
                            aria-label="Postavke obavijesti"
                            href="/settings#obavijesti"
                        >
                            <Settings aria-hidden className="size-5" />
                        </Button>
                        <FarmViewPicker<FarmNotificationsFilter>
                            className="max-[415px]:[&>span]:hidden"
                            label="Prikaz obavijesti"
                            value={filter}
                            onValueChange={onFilterChange}
                            options={[
                                {
                                    value: 'unread',
                                    label: 'Nepročitane',
                                    icon: 'mail',
                                },
                                { value: 'all', label: 'Sve', icon: 'inbox' },
                            ]}
                        />
                    </>
                }
            />
            {count > 0 && (
                <Button
                    className="min-h-11 px-0 font-semibold text-primary"
                    variant="link"
                    loading={markAllPending}
                    onClick={() => onMarkAllRead(unreadNotificationIds)}
                >
                    Označi sve kao pročitane ({count})
                </Button>
            )}
            {actionError && (
                <Alert role="alert" color="danger">
                    Promjena nije spremljena. Pokušaj ponovno.
                </Alert>
            )}
            {isError ? (
                <Alert
                    color="danger"
                    endDecorator={
                        <Button
                            size="lg"
                            className="rounded-xl"
                            variant="outlined"
                            onClick={onRetry}
                        >
                            Pokušaj ponovno
                        </Button>
                    }
                >
                    Obavijesti nisu učitane.
                </Alert>
            ) : isLoading ? (
                <FarmNotificationSkeletons />
            ) : visibleNotifications.length === 0 ? (
                <EmptyNotificationsState
                    filter={filter}
                    onShowAll={() => onFilterChange('all')}
                />
            ) : (
                <div className="farm-list">
                    {visibleNotifications.map((notification) => (
                        <FarmNotificationListItem
                            key={notification.id}
                            notification={notification}
                            onNotificationOpen={(item, target) => {
                                if (!target) setOpened(item);
                                onNotificationOpen(item, target);
                            }}
                            onReadChange={onNotificationReadChange}
                            readPending={
                                markAllPending ||
                                readPendingIds?.has(notification.id)
                            }
                        />
                    ))}
                </div>
            )}
            {olderError && (
                <Alert role="alert" color="danger">
                    Starije obavijesti nisu učitane.
                </Alert>
            )}
            {onLoadOlder && (
                <Button
                    size="lg"
                    className="w-full rounded-xl"
                    variant="outlined"
                    loading={loadingOlder}
                    onClick={onLoadOlder}
                >
                    Učitaj starije obavijesti
                </Button>
            )}
            {opened && (
                <Modal
                    title={opened.header}
                    open
                    onOpenChange={(open) => {
                        if (!open) setOpened(null);
                    }}
                >
                    <h2 className="farm-dialog-title mb-3 pr-9 [overflow-wrap:anywhere]">
                        {opened.header}
                    </h2>
                    <Markdown>{opened.content}</Markdown>
                    <Button
                        size="lg"
                        className="mt-4 w-full rounded-xl"
                        onClick={() => setOpened(null)}
                    >
                        U redu
                    </Button>
                </Modal>
            )}
        </div>
    );
}
