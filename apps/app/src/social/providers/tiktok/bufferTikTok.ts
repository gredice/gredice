import 'server-only';

import { readSocialProviderEnv } from '../config';
import {
    type FetchLike,
    invalidDestination,
    invalidRequest,
    missingCredentials,
} from '../http';
import { destinationError } from '../setupDestinations';
import type { SocialPostInput, SocialPublishResult } from '../types';
import { BufferClient } from './bufferClient';

export function bufferMedia({
    postType,
    mediaUrls = [],
    body,
    title,
}: Pick<SocialPostInput, 'postType' | 'mediaUrls' | 'body' | 'title'>) {
    const video = postType === 'video' || postType === 'reel';
    if (
        video
            ? mediaUrls.length !== 1
            : !['image', 'carousel'].includes(postType) ||
              !mediaUrls.length ||
              mediaUrls.length > 10
    )
        return invalidRequest(
            'Za TikTok putem Buffera odaberi jedan video ili najviše deset fotografija.',
        );
    const text = video ? body || title : body || '';
    if (Array.from(text).length > 2200)
        return invalidRequest(
            'Opis objave na TikToku može imati najviše 2200 znakova.',
        );
    const type = video ? 'video' : 'image';
    const files = [];
    for (const media of mediaUrls) {
        const url = URL.parse(media.url);
        if (url?.protocol !== 'https:' || url.username || url.password)
            return invalidRequest(
                'Za Buffer upotrijebi izravnu javnu HTTPS poveznicu na medij.',
            );
        const extension =
            /\.([a-z0-9]+)$/i.exec(url.pathname)?.[1].toLowerCase() ?? '';
        if (
            video
                ? media.type !== 'video' ||
                  !['mp4', 'mov', 'webm'].includes(extension)
                : media.type === 'video' ||
                  !['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(extension)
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
    return {
        ok: true as const,
        files,
        text,
        photoTitle: video ? undefined : title,
    };
}

function clientFor(providerAccountKey: string, fetchImpl: FetchLike) {
    const key = readSocialProviderEnv('tiktok', 'BUFFER_API_KEY', {
        providerAccountKey,
    });
    return key ? new BufferClient(key, fetchImpl) : null;
}

export async function checkBufferChannels(
    providerAccountKey: string,
    destinations: string[],
    fetchImpl: FetchLike = fetch,
) {
    const client = clientFor(providerAccountKey, fetchImpl);
    if (!client)
        return {
            ok: false,
            message: 'Na poslužitelju nedostaje API ključ za Buffer.',
        };
    const result = await client.channels(destinations);
    // Only the result and local copy should cross the server action boundary.
    return result.ok
        ? {
              ok: true,
              message:
                  destinations.length === 1
                      ? 'TikTok kanal povezan je s Bufferom.'
                      : 'Svi odabrani TikTok kanali povezani su s Bufferom.',
          }
        : { ok: false, message: result.message };
}

export async function publishBufferTikTok(
    input: SocialPostInput,
    destination: string,
    fetchImpl: FetchLike,
): Promise<SocialPublishResult> {
    const issue = destinationError('tiktok', destination);
    if (issue) return invalidDestination(issue);
    const client = clientFor(input.providerAccountKey, fetchImpl);
    if (!client)
        return missingCredentials(
            'tiktok',
            'Na poslužitelju nedostaje API ključ za Buffer.',
        );
    const media = bufferMedia(input);
    if (!media.ok) return media;
    const channels = await client.channels([destination]);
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
    return client.share(channel.id, assets, media.text, media.photoTitle);
}
