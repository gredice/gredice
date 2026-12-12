'use client';

import { clientAuthenticated } from '@gredice/client';
import { useCurrentUser } from '@gredice/ui/auth';
import {
    useInfiniteQuery,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query';
import { isFarmCurrentUser } from '../../components/providers/AuthAppProvider';
import type {
    FarmNotification,
    FarmNotificationsFilter,
} from './notificationTypes';

export const farmNotificationsQueryKey = ['farm', 'notifications'];

async function fetchNotificationsResponse({
    cursor,
    filter,
    limit,
    userId,
}: {
    cursor?: string;
    filter: FarmNotificationsFilter;
    limit: number;
    userId: string;
}) {
    const response = await clientAuthenticated().api.notifications.$get({
        query: {
            cursor,
            userId,
            read: filter === 'all' ? 'true' : undefined,
            limit: limit.toString(),
        },
    });

    if (!response.ok) {
        throw new Error('Failed to fetch farm notifications');
    }

    return response.json();
}

type ApiNotification = Awaited<
    ReturnType<typeof fetchNotificationsResponse>
>['items'][number];

function parseFarmNotification(
    notification: ApiNotification,
): FarmNotification {
    return {
        ...notification,
        actionUrl: notification.actionUrl ?? null,
        createdAt: new Date(notification.createdAt),
        iconUrl: notification.iconUrl ?? null,
        imageUrl: notification.imageUrl ?? null,
        linkUrl: notification.linkUrl ?? null,
        raisedBedId: notification.raisedBedId ?? null,
        readAt: notification.readAt ? new Date(notification.readAt) : null,
        timestamp: new Date(notification.timestamp),
    };
}

export function useFarmNotifications(
    filter: FarmNotificationsFilter,
    limit = 100,
) {
    const { data: currentUser } = useCurrentUser();
    const userId = currentUser?.userId;
    const accountId = isFarmCurrentUser(currentUser?.user)
        ? currentUser.user.accountId
        : null;

    return useInfiniteQuery({
        enabled: Boolean(userId),
        initialPageParam: '',
        queryFn: async ({ pageParam }) => {
            if (!userId) {
                throw new Error('Missing user');
            }

            const notifications = await fetchNotificationsResponse({
                cursor: pageParam || undefined,
                filter,
                limit,
                userId,
            });

            return {
                items: notifications.items.map(parseFarmNotification),
                nextCursor: notifications.nextCursor,
            };
        },
        getNextPageParam: (page) => page.nextCursor ?? undefined,
        select: ({ pages }) =>
            Array.from(
                new Map(
                    pages
                        .flatMap((page) => page.items)
                        .map((item) => [item.id, item]),
                ).values(),
            ),
        queryKey: [
            ...farmNotificationsQueryKey,
            { accountId, filter, limit, userId },
        ],
        staleTime: 1000 * 60,
    });
}

export function useSetFarmNotificationRead() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, read }: { id: string; read: boolean }) => {
            const response = await clientAuthenticated().api.notifications[
                ':id'
            ].$patch({
                json: {
                    read: read.toString(),
                    readWhere: 'farm',
                },
                param: { id },
            });

            if (!response.ok) {
                throw new Error(
                    'Failed to update farm notification read state',
                );
            }

            return { id, read };
        },
        onSettled: () => {
            queryClient.invalidateQueries({
                queryKey: farmNotificationsQueryKey,
            });
        },
    });
}

export function useMarkFarmNotificationsRead() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (notificationIds: string[]) => {
            if (notificationIds.length === 0) {
                return;
            }

            // Keep each request within the notification API's batch limit.
            for (let start = 0; start < notificationIds.length; start += 100) {
                const response =
                    await clientAuthenticated().api.notifications.$put({
                        json: {
                            notificationIds: notificationIds.slice(
                                start,
                                start + 100,
                            ),
                            read: 'true',
                            readWhere: 'farm',
                        },
                    });

                if (!response.ok) {
                    throw new Error(
                        'Failed to mark farm notifications as read',
                    );
                }
            }
        },
        onSettled: () => {
            queryClient.invalidateQueries({
                queryKey: farmNotificationsQueryKey,
            });
        },
    });
}
