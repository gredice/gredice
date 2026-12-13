import type { SocialPostType, SocialProvider } from '@gredice/storage';
import {
    getSocialProviderDefinition,
    isPostTypeSupportedByProvider,
} from '../../../src/social/providers/definitions';
import type { PublishingFormat } from '../../../src/social/publishingFormats';
import type { SocialPublishTarget } from '../../(actions)/socialPublishPayload';
import type { planHandoff } from '../social-planner/socialPlannerModel';
import {
    belongsToAccount,
    type PublishingAccount,
    type PublishingPost,
} from './publishingModel';

export type ChannelDraft = {
    id: string;
    provider: SocialProvider;
    accountId?: number;
    providerAccountKey: string;
    chooseAccount?: boolean;
    destination: string;
    postType?: SocialPostType;
    body?: string;
    mediaUrl?: string;
    story?: { body?: string; mediaUrl?: string };
    format?: PublishingFormat;
};

export function allowedDestinations(account?: PublishingAccount) {
    const allowed = account?.allowedDestinations;
    return Array.isArray(allowed)
        ? allowed.filter(
              (item): item is string => typeof item === 'string' && !!item,
          )
        : [];
}

export function accountChannel(account: PublishingAccount): ChannelDraft {
    return {
        id: crypto.randomUUID(),
        provider: account.provider,
        accountId: account.id,
        providerAccountKey: account.providerAccountKey,
        destination:
            account.defaultDestination || allowedDestinations(account)[0] || '',
    };
}

export function manualChannel(provider: SocialProvider): ChannelDraft {
    return {
        id: crypto.randomUUID(),
        provider,
        providerAccountKey: 'default',
        destination: '',
    };
}

export function initialChannels(
    active: PublishingAccount[],
    account?: PublishingAccount,
    handoff?: ReturnType<typeof planHandoff>,
    copy?: PublishingPost,
): ChannelDraft[] {
    if (copy) {
        const match = active.find((item) => belongsToAccount(copy, item));
        return [
            {
                ...(match
                    ? accountChannel(match)
                    : manualChannel(copy.provider)),
                providerAccountKey: copy.providerAccountKey,
                destination: copy.destination,
                postType:
                    copy.postType !== 'story' &&
                    isPostTypeSupportedByProvider(copy.provider, copy.postType)
                        ? copy.postType
                        : undefined,
            },
        ];
    }
    if (handoff) {
        return (handoff.providers ?? [handoff.provider]).map((provider) => {
            const matches = active.filter((item) => item.provider === provider);
            if (matches.length === 1) return accountChannel(matches[0]);
            return {
                ...manualChannel(provider),
                chooseAccount: matches.length > 1,
            };
        });
    }
    if (account)
        return account.status === 'active' ? [accountChannel(account)] : [];
    if (!active.length) return [manualChannel('reddit')];
    return active.length === 1 ? [accountChannel(active[0])] : [];
}

export function copiedMedia(post?: PublishingPost): string {
    if (!Array.isArray(post?.mediaUrls)) return '';
    return post.mediaUrls
        .flatMap((item: unknown) =>
            item &&
            typeof item === 'object' &&
            'url' in item &&
            typeof item.url === 'string'
                ? [item.url]
                : [],
        )
        .join('\n');
}

export function mediaLines(value: string) {
    return value
        .split(/\r?\n/)
        .map((entry) => entry.trim())
        .filter(Boolean);
}

export function isVideo(url: string) {
    return /\.(mp4|mov|m4v|webm)$/i.test(url.split(/[?#]/, 1)[0]);
}

function suggestedType(
    provider: SocialProvider,
    media: string[],
    url: string,
): SocialPostType {
    const supports = (type: SocialPostType) =>
        isPostTypeSupportedByProvider(provider, type);
    if (
        media.length > 1 &&
        supports('carousel') &&
        (!media.some(isVideo) ||
            provider === 'instagram' ||
            provider === 'threads')
    )
        return 'carousel';
    if (media.length) {
        const type = isVideo(media[0]) ? 'video' : 'image';
        if (supports(type)) return type;
        if (supports('image') && media.some((url) => !isVideo(url)))
            return 'image';
    }
    if (url.trim() && supports('link') && provider !== 'reddit') return 'link';
    return supports('text') ? 'text' : 'image';
}

export function resolveChannel(
    channel: ChannelDraft,
    media: string[],
    url: string,
) {
    const { provider, id, accountId, providerAccountKey, destination, body } =
        channel;
    const choice = media.find((item) => item === channel.mediaUrl);
    const suggested = suggestedType(provider, media, url);
    const automatic =
        choice &&
        suggested !== 'carousel' &&
        !(provider === 'google_business' && isVideo(choice))
            ? suggestedType(provider, [choice], url)
            : suggested;
    const postType = channel.postType ?? automatic;
    const noMedia = postType === 'link' || postType === 'text';
    const chooseMedia =
        !noMedia &&
        media.length > 1 &&
        postType !== 'carousel' &&
        !(
            postType === 'image' &&
            !media.some(isVideo) &&
            ['x', 'facebook', 'tiktok'].includes(provider)
        );
    const attachments = noMedia
        ? []
        : chooseMedia
          ? choice
              ? [choice]
              : []
          : media;
    const target: SocialPublishTarget = {
        id,
        accountId,
        provider,
        providerAccountKey,
        destination,
        postType,
        body,
        mediaUrls: attachments === media ? undefined : attachments.join('\n'),
    };
    const definition = getSocialProviderDefinition(provider);
    return {
        channel,
        target,
        automatic,
        attachments,
        chooseMedia,
        definition,
        label: definition?.label ?? provider,
        issue: channel.chooseAccount
            ? 'Odaberi račun.'
            : !providerAccountKey.trim() || !destination.trim()
              ? 'Provjeri račun i odredište.'
              : chooseMedia && !choice
                ? 'Odaberi jedan medij za ovaj kanal.'
                : !noMedia && !attachments.length
                  ? 'Dodaj medij za odabrani tip objave.'
                  : undefined,
    };
}

export type ResolvedChannel = ReturnType<typeof resolveChannel>;

export function localTime(time: Date) {
    return new Date(time.getTime() - time.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
}

export function futureSchedule(value: string) {
    const date = new Date(value);
    // Reject clock changes that silently normalize a nonexistent local time.
    return date.getTime() > Date.now() && localTime(date) === value
        ? date.toISOString()
        : null;
}
