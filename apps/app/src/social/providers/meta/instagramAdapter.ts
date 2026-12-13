import 'server-only';
import { setTimeout as delay } from 'node:timers/promises';
import { tryBufferPublish } from '../buffer/bufferPublishing';

import { readSocialProviderRuntimeConfig } from '../config';
import {
    type FetchLike,
    getString,
    invalidRequest,
    providerDisabled,
    providerUnavailable,
} from '../http';
import type {
    SocialPostInput,
    SocialProviderAdapter,
    SocialPublishError,
    SocialPublishResult,
} from '../types';
import {
    getMetaCreatedId,
    getMetaPermalink,
    normalizeMetaPublishResult,
    postMetaForm,
    readMetaObject,
    readMetaProviderCredentials,
} from './metaGraph';

export class InstagramProviderAdapter implements SocialProviderAdapter {
    readonly name = 'instagram' as const;
    private readonly fetchImpl: FetchLike;

    constructor(fetchImpl: FetchLike = fetch) {
        this.fetchImpl = fetchImpl;
    }

    validateConfig(
        input?: Pick<SocialPostInput, 'providerAccountKey'>,
    ): SocialPublishError | null {
        return readSocialProviderRuntimeConfig(this.name, {
            providerAccountKey: input?.providerAccountKey,
        }).enabled
            ? null
            : providerDisabled(this.name);
    }

    async publishPost(input: SocialPostInput): Promise<SocialPublishResult> {
        if (input.postType === 'story' && input.mediaUrls?.length !== 1)
            return invalidRequest(
                'Za priču odaberi točno jednu sliku ili video.',
            );
        const buffered = await tryBufferPublish(
            this.name,
            input,
            this.fetchImpl,
        );
        if (buffered) return buffered;
        const credentials = readMetaProviderCredentials({
            provider: this.name,
            providerAccountKey: input.providerAccountKey,
            destination: input.destination,
        });
        if (isSocialPublishError(credentials)) return credentials;

        if (!input.mediaUrls?.length) {
            return invalidRequest(
                'Instagram publishing requires at least one image or video URL.',
            );
        }

        const baseUrl = `https://graph.facebook.com/${credentials.graphVersion}`;
        const container = await this.createContainer(
            input,
            credentials,
            baseUrl,
        );
        if (!container.ok) return container;
        const processingError = await this.waitForContainer(
            baseUrl,
            container.containerId,
            credentials.accessToken,
        );
        if (processingError) return processingError;

        const publishPayload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/media_publish`,
            params: new URLSearchParams({
                creation_id: container.containerId,
                access_token: credentials.accessToken,
            }),
        });
        if (isSocialPublishError(publishPayload)) return publishPayload;

        const providerPostId = getMetaCreatedId(publishPayload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl,
                  objectId: providerPostId,
                  accessToken: credentials.accessToken,
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: credentials.destination,
                mediaContainerId: container.containerId,
                graphVersion: credentials.graphVersion,
            },
        });
    }

    // Poll only the read endpoint. Never retry a publish request, including
    // after an ambiguous response from Meta.
    private async waitForContainer(
        baseUrl: string,
        id: string,
        accessToken: string,
    ) {
        const url = `${baseUrl}/${encodeURIComponent(id)}?fields=status_code`;
        for (const wait of [0, 1000, 3000, 8000, 18000]) {
            if (wait) await delay(wait);
            const payload = await readMetaObject(
                this.fetchImpl,
                url,
                accessToken,
            );
            const status = getString(payload, 'status_code');
            if (status === 'FINISHED') return null;
            if (status === 'ERROR' || status === 'EXPIRED')
                return invalidRequest(
                    'Instagram nije mogao obraditi medij. Provjeri format i dostupnost datoteke.',
                );
            if (status !== 'IN_PROGRESS') break;
        }
        return providerUnavailable(
            'Instagram nije potvrdio završetak obrade medija.',
        );
    }

    private async createContainer(
        input: SocialPostInput,
        credentials: {
            accessToken: string;
            destination: string;
        },
        baseUrl: string,
    ): Promise<{ ok: true; containerId: string } | SocialPublishError> {
        if (input.postType === 'carousel') {
            return await this.createCarouselContainer(
                input,
                credentials,
                baseUrl,
            );
        }

        const media = input.mediaUrls?.[0];
        if (!media) {
            return invalidRequest('Instagram media URL is required.');
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
        });
        const caption = input.body || input.title;
        if (caption && input.postType !== 'story')
            params.set('caption', caption);

        if (input.postType === 'story') {
            params.set('media_type', 'STORIES');
        } else if (input.postType === 'reel' || input.postType === 'video') {
            params.set('media_type', 'REELS');
            params.set('share_to_feed', 'true');
        }

        if (media.type === 'video' || input.postType === 'reel') {
            params.set('video_url', media.url);
        } else {
            params.set('image_url', media.url);
        }

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/media`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerId }
            : {
                  ok: false,
                  code: 'provider_unavailable',
                  message: 'Instagram container creation returned no id.',
                  retriable: true,
              };
    }

    private async createCarouselContainer(
        input: SocialPostInput,
        credentials: {
            accessToken: string;
            destination: string;
        },
        baseUrl: string,
    ): Promise<{ ok: true; containerId: string } | SocialPublishError> {
        const mediaUrls = input.mediaUrls ?? [];
        if (mediaUrls.length < 2 || mediaUrls.length > 10) {
            return invalidRequest(
                'Instagram carousel publishing requires two to ten media URLs.',
            );
        }

        const childContainerIds: string[] = [];
        for (const media of mediaUrls) {
            const params = new URLSearchParams({
                access_token: credentials.accessToken,
                is_carousel_item: 'true',
            });
            if (media.type === 'video') {
                params.set('media_type', 'VIDEO');
                params.set('video_url', media.url);
            } else {
                params.set('image_url', media.url);
            }

            const childPayload = await postMetaForm({
                provider: this.name,
                fetchImpl: this.fetchImpl,
                url: `${baseUrl}/${credentials.destination}/media`,
                params,
            });
            if (isSocialPublishError(childPayload)) return childPayload;

            const childContainerId = getMetaCreatedId(childPayload);
            if (!childContainerId) {
                return {
                    ok: false,
                    code: 'provider_unavailable',
                    message: 'Instagram carousel item creation returned no id.',
                    retriable: true,
                };
            }
            childContainerIds.push(childContainerId);
        }

        // A carousel cannot be assembled while a child video is processing.
        const childErrors = await Promise.all(
            childContainerIds.map((id) =>
                this.waitForContainer(baseUrl, id, credentials.accessToken),
            ),
        );
        for (const error of childErrors) {
            if (error) return error;
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
            media_type: 'CAROUSEL',
            children: childContainerIds.join(','),
        });
        const caption = input.body || input.title;
        if (caption) params.set('caption', caption);

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/media`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerId }
            : {
                  ok: false,
                  code: 'provider_unavailable',
                  message: 'Instagram carousel creation returned no id.',
                  retriable: true,
              };
    }
}

function isSocialPublishError(value: unknown): value is SocialPublishError {
    return Boolean(value && typeof value === 'object' && 'ok' in value);
}
