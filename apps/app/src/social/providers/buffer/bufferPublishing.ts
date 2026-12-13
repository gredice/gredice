import 'server-only';

import {
    type BufferProvider,
    bufferKey,
    publishingMethod,
    readSocialProviderRuntimeConfig,
    resolveConfiguredDestination,
} from '../config';
import {
    type FetchLike,
    invalidDestination,
    invalidRequest,
    missingCredentials,
    providerDisabled,
} from '../http';
import {
    destinationError,
    isMetaBufferDestination,
} from '../setupDestinations';
import type { SocialPostInput, SocialPublishResult } from '../types';
import {
    BufferClient,
    type BufferMetadata,
    channelLabels,
} from './bufferClient';

export function bufferMedia(
    provider: BufferProvider,
    {
        postType,
        mediaUrls = [],
        body,
        title,
        url: link,
    }: Pick<
        SocialPostInput,
        'postType' | 'mediaUrls' | 'body' | 'title' | 'url'
    >,
) {
    const video = postType === 'video' || postType === 'reel';
    const story = postType === 'story';
    const facebook = provider === 'facebook';
    const tiktok = provider === 'tiktok';
    const textOnly = facebook && (postType === 'text' || postType === 'link');
    const count = mediaUrls.length;
    if (textOnly) {
        if (count)
            return invalidRequest(
                'Za objavu s medijima odaberi sliku, video ili vrtuljak.',
            );
        if ((!body && !title && !link) || (postType === 'link' && !link))
            return invalidRequest(
                'Dodaj tekst ili poveznicu za Facebook objavu.',
            );
    } else if (video || story) {
        if (
            count !== 1 ||
            (story && tiktok) ||
            (video && mediaUrls[0].type !== 'video')
        )
            return invalidRequest(
                'Za video ili priču odaberi jednu odgovarajuću datoteku.',
            );
    } else if (
        !['image', 'carousel'].includes(postType) ||
        count < (postType === 'carousel' ? 2 : 1) ||
        count > 10 ||
        ((tiktok || facebook || postType === 'image') &&
            mediaUrls.some((file) => file.type === 'video'))
    )
        return invalidRequest(
            tiktok
                ? 'Za TikTok putem Buffera odaberi jedan video ili najviše deset fotografija.'
                : 'Odaberi do deset fotografija. Instagram vrtuljak može sadržavati i videozapise.',
        );

    // Story copy is rendered into the asset by the composer.
    const text = story ? '' : tiktok && !video ? body || '' : body || title;
    if (!facebook && Array.from(text).length > 2200)
        return invalidRequest(
            `Opis za ${channelLabels[provider]} može imati najviše 2200 znakova.`,
        );
    const files = [];
    for (const media of mediaUrls) {
        const url = URL.parse(media.url);
        if (url?.protocol !== 'https:' || url.username || url.password)
            return invalidRequest(
                'Za Buffer upotrijebi izravnu javnu HTTPS poveznicu na medij.',
            );
        const extension =
            /\.([a-z0-9]+)$/i.exec(url.pathname)?.[1].toLowerCase() ?? '';
        const type = media.type === 'video' ? 'video' : 'image';
        if (
            type === 'video'
                ? !['mp4', 'mov', 'webm'].includes(extension)
                : !['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(extension)
        )
            return invalidRequest(
                'Odaberi video u formatu MP4, MOV ili WebM ili fotografije u formatu JPG, PNG, WebP ili HEIC.',
            );
        files.push({
            url: media.url,
            name: `gredice.${extension}`,
            type,
        } as const);
    }

    let metadata: BufferMetadata | undefined;
    if (tiktok) {
        if (!video && title) metadata = { tiktok: { title } };
    } else if (facebook) {
        metadata = {
            facebook: {
                type: story ? 'story' : postType === 'reel' ? 'reel' : 'post',
                ...(link && textOnly ? { linkAttachment: { url: link } } : {}),
            },
        };
    } else {
        metadata = {
            instagram: {
                type: story ? 'story' : video ? 'reel' : 'post',
                shouldShareToFeed: !story,
            },
        };
    }
    return { ok: true as const, files, text, metadata };
}

function clientFor(
    provider: BufferProvider,
    providerAccountKey: string,
    fetchImpl: FetchLike,
) {
    const key = bufferKey(provider, { providerAccountKey });
    return key ? new BufferClient(key, fetchImpl) : null;
}

export async function checkBufferChannels(
    provider: BufferProvider,
    providerAccountKey: string,
    destinations: string[],
    fetchImpl: FetchLike = fetch,
) {
    const client = clientFor(provider, providerAccountKey, fetchImpl);
    if (!client)
        return {
            ok: false,
            message: 'Na poslužitelju nedostaje API ključ za Buffer.',
        };
    const result = await client.channels(provider, destinations);
    const label = channelLabels[provider];
    // Only the result and local copy should cross the server action boundary.
    return result.ok
        ? {
              ok: true,
              message:
                  destinations.length === 1
                      ? `${label} kanal povezan je s Bufferom.`
                      : `Svi odabrani ${label} kanali povezani su s Bufferom.`,
          }
        : { ok: false, message: result.message };
}

// A null return explicitly selects the existing direct API. Buffer errors never
// fall through to a second publishing attempt.
export async function tryBufferPublish(
    provider: BufferProvider,
    input: SocialPostInput,
    fetchImpl: FetchLike,
): Promise<SocialPublishResult | null> {
    const options = { providerAccountKey: input.providerAccountKey };
    const method = publishingMethod(provider, options);
    const config = readSocialProviderRuntimeConfig(provider, options);
    if (!config.enabled) return providerDisabled(provider);
    if (method === 'invalid')
        return invalidRequest(
            `Za ${channelLabels[provider]} postavi PUBLISH_VIA na buffer ili direct.`,
        );
    if (method === 'direct') {
        if (
            provider !== 'tiktok' &&
            isMetaBufferDestination(
                input.destination?.trim() || config.defaultDestination,
            )
        )
            return invalidDestination(
                'Za ovaj kanal postavi PUBLISH_VIA=buffer.',
            );
        return null;
    }
    if (!config.allowedDestinations.size)
        return invalidDestination(
            'Za Buffer na poslužitelju dopusti odredišni kanal.',
        );
    const resolved = resolveConfiguredDestination(
        provider,
        input.destination,
        config,
    );
    if (!resolved.ok) return invalidDestination(resolved.message);
    const destination = resolved.destination;
    const issue = destinationError(provider, destination);
    if (issue) return invalidDestination(issue);
    if (provider !== 'tiktok' && !isMetaBufferDestination(destination))
        return invalidDestination('Kopiraj poveznicu na kanal iz Buffera.');
    const client = clientFor(provider, input.providerAccountKey, fetchImpl);
    if (!client)
        return missingCredentials(
            provider,
            'Na poslužitelju nedostaje API ključ za Buffer.',
        );
    const media = bufferMedia(provider, input);
    if (!media.ok) return media;
    const channels = await client.channels(provider, [destination]);
    if (!channels.ok) return channels;
    const [channel] = channels.value;
    const uploaded = await Promise.all(
        media.files.map((file) => client.upload(channel.organizationId, file)),
    );
    const assets = [];
    for (const file of uploaded) {
        if (!file.ok) return file;
        assets.push(file.value);
    }
    return client.share(channel.id, assets, media.text, media.metadata);
}
