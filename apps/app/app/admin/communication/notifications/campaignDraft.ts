import {
    sanitizeGrediceLinkUrl,
    validateHostedImageUrl,
} from '@gredice/js/urls';
import type { SelectNotificationCampaign } from '@gredice/storage';

export const initialDraft = {
    name: '',
    header: '',
    content: '',
    linkUrl: '',
    actionLabel: '',
    actionUrl: '',
    iconUrl: '',
    imageUrl: '',
    category: 'admin_campaigns',
    eventType: 'admin_bulk_message',
    inApp: true,
    push: false,
    email: false,
    digest: false,
};
export type CampaignDraft = typeof initialDraft;
export type CampaignChannel = 'inApp' | 'push' | 'email' | 'digest';
export const channels: { key: CampaignChannel; label: string }[] = [
    { key: 'inApp', label: 'U aplikaciji' },
    { key: 'push', label: 'Push' },
    { key: 'email', label: 'Email' },
    { key: 'digest', label: 'Sažetak' },
];

export const campaignStatuses = {
    draft: 'Skica',
    scheduled: 'Zakazano',
    queued: 'U redu za slanje',
    sending: 'Slanje u tijeku',
    sent: 'Poslano',
    failed: 'Slanje nije uspjelo',
    cancelled: 'Otkazano',
};

export function parseCampaignDraft(
    draft: CampaignDraft,
    scheduledAt: Date | null,
    now = new Date(),
) {
    const name = draft.name.trim();
    const header = draft.header.trim();
    const content = draft.content.trim();
    const category = draft.category.trim();
    const eventType = draft.eventType.trim();
    const actionLabel = draft.actionLabel.trim() || null;
    const iconUrl = draft.iconUrl.trim() || null;
    const imageUrl = draft.imageUrl.trim() || null;
    const linkUrl = sanitizeGrediceLinkUrl(draft.linkUrl.trim()) ?? null;
    const actionUrl = sanitizeGrediceLinkUrl(draft.actionUrl.trim()) ?? null;

    if (!name || !header || !content)
        return { error: 'Unesite naziv kampanje, naslov i poruku.' };
    if (!category || !eventType)
        return {
            error: 'U odjeljku Napredno unesite kategoriju i vrstu događaja.',
        };
    if (
        header.length > 160 ||
        name.length > 160 ||
        content.length > 2000 ||
        category.length > 80 ||
        eventType.length > 120 ||
        (actionLabel && actionLabel.length > 80)
    ) {
        return { error: 'Skratite tekst u poljima kampanje.' };
    }
    if (!channels.some(({ key }) => draft[key] === true))
        return { error: 'Odaberite barem jedan kanal.' };
    if (
        (iconUrl && validateHostedImageUrl(iconUrl)) ||
        (imageUrl && validateHostedImageUrl(imageUrl))
    ) {
        return {
            error: 'Slika i ikona moraju biti na dopuštenom spremištu Gredica.',
        };
    }
    if (
        (draft.linkUrl.trim() && !linkUrl) ||
        (draft.actionUrl.trim() && !actionUrl) ||
        [linkUrl, actionUrl, iconUrl, imageUrl].some(
            (url) => url && url.length > 2048,
        )
    ) {
        return {
            error: 'Provjerite poveznice. Koristite adrese Gredica ili relativne putanje.',
        };
    }
    if (Boolean(actionLabel) !== Boolean(actionUrl))
        return { error: 'Za gumb unesite i naziv i poveznicu.' };
    if (
        scheduledAt !== null &&
        (!(scheduledAt instanceof Date) || !(scheduledAt > now))
    )
        return { error: 'Odaberite budući datum i vrijeme slanja.' };

    const message = {
        header,
        content,
        category,
        iconUrl,
        imageUrl,
        actionLabel,
        actionUrl,
        linkUrl,
        safeImageUrl: imageUrl,
        safeLinkUrl: linkUrl,
    };
    return {
        message,
        name,
        eventType,
        scheduledAt,
        channelPolicy: {
            inApp: draft.inApp === true,
            push: draft.push === true,
            email: draft.email === true,
            digest: draft.digest === true,
            required: false,
            respectPreferences: true,
        },
    };
}

export function savedCampaignDraft(
    campaign: SelectNotificationCampaign,
): CampaignDraft {
    return {
        name: campaign.name,
        header: campaign.header,
        content: campaign.content,
        linkUrl: campaign.safeLinkUrl ?? '',
        iconUrl: campaign.iconUrl ?? '',
        imageUrl: campaign.safeImageUrl ?? '',
        actionLabel: campaign.actionLabel ?? '',
        actionUrl: campaign.safeActionUrl ?? '',
        eventType: campaign.eventType,
        category: campaign.category,
        inApp: campaign.channelPolicy.inApp,
        email: campaign.channelPolicy.email,
        push: campaign.channelPolicy.push,
        digest: campaign.channelPolicy.digest,
    };
}
