import 'server-only';

import type { SelectSocialPost } from '@gredice/storage';
import type { SocialConfirmationResult } from '@gredice/storage/socialConfirmation';
import { facebookReelPermalink } from '../facebookReelPermalink';
import { BufferClient } from './buffer/bufferClient';
import {
    bufferKey,
    readSocialProviderEnv,
    readSocialProviderRuntimeConfig,
    resolveConfiguredDestination,
    supportsBuffer,
} from './config';
import { GoogleBusinessProviderAdapter } from './googleBusiness/googleBusinessAdapter';
import {
    type FetchLike,
    getArray,
    getNestedString,
    getRecord,
    getString,
    isRecord,
    readJsonResponse,
} from './http';
import { metaGraphVersion, readMetaResponse } from './meta/metaGraph';
import { destinationError } from './setupDestinations';

const pending = { status: 'pending' } as const;
const manual = { status: 'manual' } as const;

function published(
    link?: string,
    date?: string | number,
): SocialConfirmationResult {
    const url = link && URL.parse(link);
    const time = date ? new Date(date) : null;
    return {
        status: 'published',
        permalink:
            url && url.protocol === 'https:' && !url.username && !url.password
                ? url.href
                : undefined,
        publishedAt:
            time &&
            Number.isFinite(time.getTime()) &&
            time.getTime() <= Date.now()
                ? time
                : undefined,
    };
}

function failed(message: string, retryable: boolean): SocialConfirmationResult {
    return { status: 'failed', message, retryable };
}

async function bufferStatus(
    post: SelectSocialPost,
    id: string,
    send: FetchLike,
) {
    if (!supportsBuffer(post.provider)) return manual;
    const channel = getString(post.providerMetadata, 'channelId');
    const key = bufferKey(post.provider, post);
    if (
        !key ||
        !channel ||
        (post.provider !== 'tiktok' && post.destination !== `buffer:${channel}`)
    )
        return manual;
    const data = await new BufferClient(key, send).postStatus(id);
    if (!data) return pending;
    if (
        data.id !== id ||
        data.channelId !== channel ||
        data.schedulingType !== 'automatic'
    )
        return manual;
    const link = getString(data, 'externalLink');
    const sentAt = getString(data, 'sentAt');
    if (data.status === 'sent') return published(link, sentAt);
    if (data.status === 'error') {
        if (
            link ||
            sentAt ||
            getString(post.providerMetadata, 'status') === 'sent'
        )
            return manual;
        return failed(
            'Buffer nije uspio objaviti sadržaj. Provjeri kanal i medije u Bufferu prije ponovnog slanja.',
            true,
        );
    }
    return data.status === 'sending' || data.status === 'scheduled'
        ? pending
        : manual;
}

async function metaStatus(
    post: SelectSocialPost,
    id: string,
    token: string,
    send: FetchLike,
) {
    if (!/^\d+(_\d+)?$/.test(id)) return manual;
    const facebook = post.provider === 'facebook';
    const base =
        post.provider === 'threads'
            ? 'https://graph.threads.net/v1.0'
            : `https://graph.facebook.com/${metaGraphVersion(post.provider, post)}`;
    const video =
        facebook &&
        (post.postType === 'reel' ||
            post.postType === 'video' ||
            getString(post.providerMetadata, 'submittedAs') === 'page_video');
    const story = facebook && !video && post.postType === 'story';
    const fields = story
        ? 'post_id,url'
        : video
          ? 'id,status,permalink_url'
          : facebook
            ? 'id,is_published,permalink_url,created_time'
            : 'id,permalink,timestamp';
    const path = story ? `${post.destination}/stories` : id;
    const response = await readMetaResponse(
        send,
        `${base}/${path}?fields=${fields}`,
        token,
    );
    if (!response?.ok || !isRecord(response.payload) || response.payload.error)
        return pending;
    const data = response.payload;
    if (story) {
        const match = getArray(data, 'data').find(
            (item) => getString(item, 'post_id') === id,
        );
        return match ? published(getString(match, 'url')) : pending;
    }
    if (data.id !== id) return pending;
    if (!facebook) {
        // This is the final media node returned by media_publish / threads_publish,
        // never the upload container (FINISHED only means ready to publish).
        const link = getString(data, 'permalink');
        const timestamp = getString(data, 'timestamp');
        return link || (timestamp && Number.isFinite(Date.parse(timestamp)))
            ? published(link, timestamp)
            : pending;
    }
    const link = getString(data, 'permalink_url');
    if (!video)
        return data.is_published === true
            ? published(link, getString(data, 'created_time'))
            : pending;
    const status = getRecord(data, 'status');
    const phase = getRecord(status, 'publishing_phase');
    const publishedVideo =
        phase?.publish_status === 'published' ||
        (!phase?.publish_status && phase?.status === 'complete');
    if (status?.video_status === 'error' || phase?.status === 'error') {
        if (publishedVideo || link) return manual;
        return failed(
            'Facebook nije uspio obraditi video. Provjeri format i trajanje videozapisa.',
            true,
        );
    }
    if (!publishedVideo || status?.video_status !== 'ready') return pending;
    return published(
        post.postType === 'reel' ? facebookReelPermalink(link, id) : link,
    );
}

async function tiktokStatus(id: string, token: string, send: FetchLike) {
    const response = await send(
        'https://open.tiktokapis.com/v2/post/publish/status/fetch/',
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json; charset=UTF-8',
            },
            body: JSON.stringify({ publish_id: id }),
        },
    );
    if (!response.ok) return pending;
    const payload = await readJsonResponse(response);
    if (getNestedString(payload, 'error', 'code') !== 'ok') return pending;
    const data = getRecord(payload, 'data');
    if (data?.status === 'PUBLISH_COMPLETE') return published();
    if (data?.status !== 'FAILED') return pending;
    if (
        getArray(data, 'publicaly_available_post_id').length ||
        getArray(data, 'publicly_available_post_id').length
    )
        return manual;
    if (
        data.fail_reason === 'internal' ||
        data.fail_reason === 'video_pull_failed' ||
        data.fail_reason === 'photo_pull_failed'
    )
        return failed(
            'TikTok nije uspio obraditi medij. Provjeri dostupnost datoteke pa pokušaj ponovno.',
            true,
        );
    return failed(
        'TikTok je odbio objavu. Provjeri ograničenja računa i pravila za sadržaj na TikToku.',
        false,
    );
}

async function linkedInStatus(
    post: SelectSocialPost,
    id: string,
    token: string,
    send: FetchLike,
) {
    if (!/^urn:li:(?:share|ugcPost):\d+$/.test(id)) return manual;
    const response = await send(
        `https://api.linkedin.com/rest/posts/${encodeURIComponent(id)}?viewContext=AUTHOR`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'X-Restli-Protocol-Version': '2.0.0',
                'Linkedin-Version':
                    readSocialProviderEnv('linkedin', 'API_VERSION', post) ||
                    '202605',
            },
        },
    );
    if (!response.ok) return pending;
    const data = await readJsonResponse(response);
    if (!isRecord(data) || data.id !== id || data.author !== post.destination)
        return pending;
    if (data.lifecycleState === 'PUBLISHED')
        return published(
            `https://www.linkedin.com/feed/update/${encodeURIComponent(id)}`,
            typeof data.publishedAt === 'number' ? data.publishedAt : undefined,
        );
    if (data.lifecycleState === 'PUBLISH_FAILED')
        return failed(
            'LinkedIn je odbio objavu. Uredi sadržaj prije novog slanja.',
            false,
        );
    return pending;
}

export async function checkSocialPublication(
    post: SelectSocialPost,
    fetchImpl: FetchLike = fetch,
): Promise<SocialConfirmationResult> {
    const { provider, providerSubmissionId: id, destination } = post;
    if (
        post.status !== 'submitted' ||
        !id ||
        destinationError(provider, destination)
    )
        return manual;
    const config = readSocialProviderRuntimeConfig(provider, post);
    if (
        !config.enabled ||
        !resolveConfiguredDestination(provider, destination, config).ok
    )
        return manual;

    // One deadline for the entire lookup, including Google token refresh.
    const signal = AbortSignal.timeout(8_000);
    const send: FetchLike = (url, init) =>
        fetchImpl(url, {
            ...init,
            cache: 'no-store',
            redirect: 'error',
            signal,
        });
    try {
        // Use the receipt's transport even if the account has since changed.
        if (getString(post.providerMetadata, 'via') === 'buffer')
            return await bufferStatus(post, id, send);
        if (
            (provider === 'facebook' || provider === 'instagram') &&
            !/^\d+$/.test(destination)
        )
            return manual;
        if (provider === 'google_business') {
            if (
                !/^accounts\/\d+\/locations\/\d+\/localPosts\/[\w-]+$/.test(
                    id,
                ) ||
                !id.startsWith(`${destination}/localPosts/`)
            )
                return manual;
            const data = await new GoogleBusinessProviderAdapter(
                send,
            ).postStatus(post.providerAccountKey, id);
            if (!isRecord(data) || data.name !== id) return pending;
            if (data.state === 'LIVE')
                return published(getString(data, 'searchUrl'));
            if (data.state === 'REJECTED')
                return failed(
                    'Google je odbio objavu. Provjeri pravila za sadržaj na profilu tvrtke.',
                    false,
                );
            return pending;
        }
        const token = readSocialProviderEnv(provider, 'ACCESS_TOKEN', post);
        if (!token) return manual;
        switch (provider) {
            case 'tiktok':
                return await tiktokStatus(id, token, send);
            case 'linkedin':
                return await linkedInStatus(post, id, token, send);
            case 'threads':
            case 'facebook':
            case 'instagram':
                return await metaStatus(post, id, token, send);
            default:
                return manual;
        }
    } catch {
        // Transport errors are never proof that a post failed.
        return pending;
    }
}
