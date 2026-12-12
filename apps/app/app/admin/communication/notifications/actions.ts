'use server';

import {
    cancelNotificationCampaign,
    createNotification,
    createNotificationCampaign,
    enqueueNotificationCampaign,
    getNotificationCampaign,
    previewNotificationCampaignAudience,
} from '@gredice/storage';
import { auth } from '../../../../lib/auth/auth';
import {
    type CampaignDraft,
    parseCampaignDraft,
    savedCampaignDraft,
} from './campaignDraft';

export async function reviewCampaignAction(
    draft: CampaignDraft,
    scheduledAt: Date | null,
) {
    const { userId, accountId } = await auth(['admin']);
    const parsed = parseCampaignDraft(draft, scheduledAt);
    if (!parsed.message) return { error: parsed.error };
    const { message, channelPolicy, name, eventType } = parsed;

    const id = await createNotificationCampaign({
        ...message,
        name,
        eventType,
        channelPolicy,
        scheduledAt,
        audience: { type: 'all' },
        primaryChannel: channelPolicy.inApp
            ? 'in_app'
            : channelPolicy.push
              ? 'push'
              : 'email',
        priority: 'normal',
        safeActionUrl: message.actionUrl,
        deliveryMetadata: { source: 'admin_composer' },
        createdByUserId: userId,
        createdFromAccountId: accountId,
    });
    const saved = await getNotificationCampaign(id);
    if (!saved) return { error: 'Spremljena skica nije dostupna.' };
    const { targetCount, userCount, accountCount } =
        await previewNotificationCampaignAudience(saved.audience);
    return {
        campaign: {
            id: saved.id,
            status: saved.status,
            savedAt: saved.createdAt,
            scheduledAt: saved.scheduledAt,
            draft: savedCampaignDraft(saved),
            targetCount,
            userCount,
            accountCount,
        },
    };
}

export async function campaignStatusAction(
    id: string,
    action: 'queue' | 'cancel' | 'check' | 'edit',
) {
    const { userId, accountId } = await auth(['admin']);
    const campaign = await getNotificationCampaign(id);
    if (
        !campaign ||
        campaign.createdByUserId !== userId ||
        campaign.createdFromAccountId !== accountId ||
        campaign.deliveryMetadata.source !== 'admin_composer' ||
        campaign.audience.type !== 'all'
    ) {
        return { error: 'Kampanja nije dostupna.' };
    }

    let result: typeof campaign | undefined;
    if (action === 'queue' && campaign.status === 'draft') {
        if (campaign.scheduledAt && campaign.scheduledAt <= new Date())
            return {
                error: 'Vrijeme slanja je prošlo. Uredite raspored i ponovno pregledajte skicu.',
            };
        result = await enqueueNotificationCampaign({
            id,
            requestedByUserId: userId,
            draftOnly: true,
        });
    } else if (
        action === 'cancel' ||
        (action === 'edit' && campaign.status === 'draft')
    ) {
        // A saved review is immutable. Editing retires its id so a stale tab
        // cannot enqueue it. A campaign already queued elsewhere stays intact.
        result = await cancelNotificationCampaign({
            id,
            cancelledByUserId: userId,
            draftOnly: action === 'edit',
        });
    } else {
        result = campaign;
    }
    if (!result) return { error: 'Kampanja nije dostupna.' };
    return { status: result.status };
}

export async function sendTestNotificationAction(draft: CampaignDraft) {
    const { userId, accountId } = await auth(['admin']);
    const parsed = parseCampaignDraft(draft, null);
    if (!parsed.message) return { error: parsed.error };
    await createNotification(
        {
            ...parsed.message,
            type: parsed.eventType,
            accountId,
            userId,
            primaryChannel: 'in_app',
            timestamp: new Date(),
        },
        { routeDelivery: false },
    );
    return { success: true };
}
