import {
    type AccountDeletionFenceTransaction,
    type AdventReminderWindow,
    isAdventReminderPushStillDue,
    type SelectNotification,
} from '@gredice/storage';
import {
    getAdventCampaignStatus,
    getEnabledAdventCampaign,
} from './adventCampaign';

export function getAdventReminderWindow(
    now: Date,
): AdventReminderWindow | null {
    const campaign = getEnabledAdventCampaign();
    if (!campaign) return null;
    const status = getAdventCampaignStatus(campaign, now, {
        receipts: [],
        physicalGiftEarned: false,
    });
    const door = status.days.find(({ day }) => day === status.campaign.today);
    return door && status.campaign.status === 'active'
        ? {
              campaignId: status.campaign.id,
              day: door.day,
              opensAt: new Date(door.opensAt),
              closesAt: new Date(door.closesAt),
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
