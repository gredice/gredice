import {
    getAccountIds,
    getAccounts,
    getAllRaisedBeds,
    getGardens,
    getNotifications,
    getNotificationsByAccount,
    getNotificationsByUser,
} from '@gredice/storage';
import {
    LoadOlderHistory,
    type RaisedBedHistory,
} from '../raised-beds/LoadOlderHistory';
import { getBedGardenName } from '../raised-beds/raisedBedDetailData';
import { deleteNotifications } from './(actions)/notificationActions';
import type { NotificationTableRow } from './NotificationsTable';
import { NotificationsTableCardClient } from './NotificationsTableCardClient';

type NotificationTableCardProps = {
    accountId?: string;
    userId?: string;
    gardenId?: number;
    raisedBedId?: number;
    raisedBedPhysicalId?: string | null;
    showCard?: boolean;
    showAccountLabels?: boolean;
    showAccountColumn?: boolean;
    limit?: number;
    page?: number;
    scroll?: boolean;
    history?: RaisedBedHistory;
};

async function getAccountOptions(showLabels: boolean) {
    if (!showLabels) {
        const ids = await getAccountIds();
        return ids.map(({ id }) => ({ id, label: id }));
    }

    const accounts = await getAccounts();
    return accounts.map((account) => ({
        id: account.id,
        label:
            account.accountUsers
                .map(({ user }) => user.userName)
                .filter(Boolean)
                .join(', ') || account.id,
    }));
}

export async function NotificationsTableCard({
    accountId,
    userId,
    gardenId,
    raisedBedId,
    raisedBedPhysicalId,
    showCard = true,
    showAccountLabels = false,
    showAccountColumn = true,
    limit = 10000,
    page = 0,
    scroll = false,
    history,
}: NotificationTableCardProps) {
    // Determine what to fetch based on provided filters
    const fetchAll = !accountId && !userId;
    const bed =
        accountId && gardenId && raisedBedId && !userId
            ? { accountId, gardenId, raisedBedId }
            : null;

    const [
        accountNotifications,
        userNotifications,
        allNotifications,
        gardens,
        raisedBeds,
        accounts,
    ] = await Promise.all([
        accountId
            ? getNotificationsByAccount(
                  accountId,
                  true,
                  page,
                  history ? history.limit + 1 : limit,
                  bed ?? undefined,
              )
            : Promise.resolve([]),
        userId
            ? getNotificationsByUser(userId, true, page, limit)
            : Promise.resolve([]),
        fetchAll ? getNotifications(page, limit) : Promise.resolve([]),
        bed
            ? getBedGardenName(bed.accountId, bed.gardenId).then((name) => [
                  { id: bed.gardenId, name },
              ])
            : getGardens(),
        bed
            ? [{ id: bed.raisedBedId, physicalId: raisedBedPhysicalId ?? null }]
            : getAllRaisedBeds(),
        getAccountOptions(showAccountLabels),
    ]);

    const accountLabels = new Map(accounts.map(({ id, label }) => [id, label]));

    // Combine notifications from different sources
    const combinedNotifications = fetchAll
        ? allNotifications
        : [...accountNotifications, ...userNotifications];

    // Filter notifications by gardenId or raisedBedId if provided
    const filteredNotifications = combinedNotifications.filter(
        (notification) => {
            if (gardenId && notification.gardenId !== gardenId) return false;
            if (raisedBedId && notification.raisedBedId !== raisedBedId)
                return false;
            return true;
        },
    );

    const gardenNames = new Map(
        gardens.map((garden) => [garden.id, garden.name]),
    );
    const raisedBedPhysicalIds = new Map(
        raisedBeds.map((raisedBed) => [raisedBed.id, raisedBed.physicalId]),
    );
    const tableRows: NotificationTableRow[] = filteredNotifications
        .slice(0, history?.limit)
        .map((notification) => ({
            id: notification.id,
            accountId: notification.accountId,
            accountLabel: notification.accountId
                ? accountLabels.get(notification.accountId) ||
                  notification.accountId
                : null,
            blockId: notification.blockId,
            category: notification.category,
            content: notification.content,
            createdAt: notification.createdAt.toISOString(),
            gardenId: notification.gardenId,
            gardenName: notification.gardenId
                ? (gardenNames.get(notification.gardenId) ?? null)
                : null,
            header: notification.header,
            imageUrl: notification.imageUrl,
            linkUrl: notification.linkUrl,
            raisedBedId: notification.raisedBedId,
            raisedBedPhysicalId: notification.raisedBedId
                ? (raisedBedPhysicalIds.get(notification.raisedBedId) ?? null)
                : null,
            readAt: notification.readAt?.toISOString() ?? null,
            timestamp: notification.timestamp.toISOString(),
            type: notification.type,
            primaryChannel: notification.primaryChannel,
            userId: notification.userId,
        }));

    return (
        <>
            <NotificationsTableCardClient
                accountId={accountId}
                accounts={accounts}
                deleteContext={{ accountId, userId, gardenId, raisedBedId }}
                deleteNotificationsAction={deleteNotifications}
                notifications={tableRows}
                scroll={scroll}
                showAccountColumn={showAccountColumn}
                showCard={showCard}
            />
            <LoadOlderHistory
                history={history}
                total={filteredNotifications.length}
            />
        </>
    );
}
