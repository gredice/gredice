'use client';

import { ArrowRight, Check, ExternalLink } from '@gredice/ui/icons';
import { ListItem } from '@gredice/ui/ListItem';
import { Markdown } from '@gredice/ui/Markdown';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import {
    type FarmNotificationNavigationTarget,
    resolveFarmNotificationNavigationTarget,
} from './notificationLinks';
import type { FarmNotification } from './notificationTypes';

interface FarmNotificationListItemProps {
    notification: FarmNotification;
    onNotificationOpen: (
        notification: FarmNotification,
        target: FarmNotificationNavigationTarget | null,
    ) => void;
    onReadChange: (notification: FarmNotification, read: boolean) => void;
    readPending?: boolean;
}

function formatTimestamp(timestamp: Date) {
    return timestamp.toLocaleDateString('hr-HR', {
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        month: 'long',
        year: 'numeric',
    });
}

export function FarmNotificationListItem({
    notification,
    onNotificationOpen,
    onReadChange,
    readPending,
}: FarmNotificationListItemProps) {
    const isRead = Boolean(notification.readAt);
    const target = resolveFarmNotificationNavigationTarget(notification);
    const actionLabel = !target
        ? 'Pročitaj'
        : target.kind === 'external'
          ? 'Otvori poveznicu'
          : target.href.startsWith('/raised-beds/')
            ? 'Otvori gredicu'
            : target.href.includes('#schedule-task-')
              ? 'Otvori zadatak'
              : 'Otvori';
    const mediaUrl = notification.iconUrl ?? notification.imageUrl;
    const readToggleLabel = isRead
        ? `Označi obavijest "${notification.header}" kao nepročitanu`
        : `Označi obavijest "${notification.header}" kao pročitanu`;

    return (
        <div className="relative">
            <ListItem
                className={cx(
                    'rounded-none py-3 pl-3 pr-14 sm:pl-4',
                    !isRead && 'bg-secondary/40 hover:bg-secondary/65',
                )}
                data-testid={`farm-notification-${notification.id}`}
                nodeId={notification.id}
                onSelected={() => onNotificationOpen(notification, target)}
                label={
                    <Row spacing={3} className="items-start">
                        {mediaUrl && (
                            /* biome-ignore lint/performance/noImgElement: Campaign media may be hosted outside Next image config. */
                            <img
                                src={mediaUrl}
                                alt=""
                                className="size-14 shrink-0 rounded-lg object-cover sm:size-16"
                            />
                        )}
                        <Stack spacing={1} className="min-w-0">
                            <Row spacing={2} className="min-w-0 items-start">
                                <Typography
                                    level="body2"
                                    semiBold
                                    className="min-w-0 flex-1 font-semibold text-foreground [overflow-wrap:anywhere]"
                                >
                                    {notification.header}
                                </Typography>
                                {target?.kind === 'external' && (
                                    <ExternalLink className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                )}
                            </Row>
                            <div className="text-sm font-normal leading-relaxed text-foreground [overflow-wrap:anywhere]">
                                <Markdown>{notification.content}</Markdown>
                            </div>
                            <Row spacing={2} className="flex-wrap gap-y-1">
                                <Typography
                                    level="body3"
                                    className="text-muted-foreground"
                                    title={notification.timestamp.toLocaleString(
                                        'hr-HR',
                                    )}
                                >
                                    {formatTimestamp(notification.timestamp)}
                                </Typography>
                            </Row>
                            <span className="mt-1 flex items-center gap-1 text-sm font-semibold text-primary">
                                {actionLabel}
                                <ArrowRight className="size-4" />
                            </span>
                        </Stack>
                    </Row>
                }
            />
            <button
                type="button"
                aria-label={readToggleLabel}
                title={readToggleLabel}
                disabled={readPending}
                className="farm-icon-action absolute top-1 right-1 disabled:opacity-50"
                onClick={() => onReadChange(notification, !isRead)}
            >
                <span
                    className={cx(
                        'grid size-5 place-items-center rounded-full',
                        isRead
                            ? 'border border-muted-foreground/60 bg-card'
                            : 'bg-primary text-primary-foreground',
                    )}
                >
                    {!isRead && <Check aria-hidden className="size-3.5" />}
                </span>
            </button>
        </div>
    );
}
