import {
    type AccountDeletionFenceTransaction,
    type AdventReminderWindow,
    isAdventReminderPushStillDue,
    type SelectNotification,
} from '@gredice/storage';
import {
    ADVENT_2026_CALENDAR_ID,
    getAdventScheduledDay,
    getEnabledAdventCampaign,
} from './adventCampaign';

export function getAdventReminderWindow(
    now: Date,
): AdventReminderWindow | null {
    if (!getEnabledAdventCampaign()) return null;
    const door = getAdventScheduledDay(now);
    return door
        ? {
              campaignId: ADVENT_2026_CALENDAR_ID,
              day: door.day,
              opensAt: door.opensAt,
              closesAt: door.scheduledDayEndsAt,
          }
        : null;
}

export async function isAdventReminderPushEligible(
    notification: SelectNotification,
    now: Date,
    db: AccountDeletionFenceTransaction,
) {
    const window = getAdventReminderWindow(now);
    if (
        !window ||
        !notification.userId ||
        notification.campaignId !== window.campaignId ||
        notification.metadata.adventDay !== window.day
    ) {
        return false;
    }
    return isAdventReminderPushStillDue(
        {
            accountId: notification.accountId,
            userId: notification.userId,
            window,
            queuedAt: notification.timestamp,
        },
        db,
    );
}
