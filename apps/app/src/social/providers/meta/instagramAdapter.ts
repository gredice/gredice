import 'server-only';
import {
    type InstagramProcessing,
    instagramProcessingWindow,
} from '@gredice/storage/instagramProcessing';
import { tryBufferPublish } from '../buffer/bufferPublishing';

import { readSocialProviderRuntimeConfig } from '../config';
import {
    type FetchLike,
    getString,
    invalidRequest,
    isRecord,
    providerDisabled,
    providerUnavailable,
} from '../http';
import type {
    SocialDeliveryResult,
    SocialPostInput,
    SocialProviderAdapter,
    SocialPublishError,
} from '../types';
import {
    getMetaCreatedId,
    getMetaPermalink,
    type MetaProviderCredentials,
    normalizeMetaPublishResult,
    postMetaForm,
    readMetaProviderCredentials,
    readMetaResponse,
} from './metaGraph';

type ContainerResult =
    | { ok: true; containerIds: string[] }
    | SocialPublishError;

function preparationFailed(message: string): SocialPublishError {
    return { ok: false, code: 'media_not_ready', message, retriable: true };
}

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

    async publishPost(input: SocialPostInput): Promise<SocialDeliveryResult> {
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

        const startedAt = Date.now();
        const container = await this.createContainer(
            input,
            credentials,
            `https://graph.facebook.com/${credentials.graphVersion}`,
        );
        if (!container.ok) return container;
        return this.advance(
            input,
            credentials,
            container.containerIds,
            startedAt,
        );
    }

    // Only the authenticated worker resumes a saved direct upload. Never
    // re-enter publishPost, which could create another upload or use Buffer.
    async resume(
        input: SocialPostInput,
        state: InstagramProcessing,
        beforePublish: (containerId: string) => Promise<void>,
    ): Promise<SocialDeliveryResult> {
        const credentials = readMetaProviderCredentials({
            provider: this.name,
            providerAccountKey: input.providerAccountKey,
            destination: input.destination,
        });
        if (state.phase === 'publishing') {
            // A previous worker may have died after the POST. Only a read
            // can settle that attempt, even if the container says FINISHED.
            const [id] = state.containerIds;
            if (
                !isSocialPublishError(credentials) &&
                state.containerIds.length === 1 &&
                (await this.checkContainer(
                    `https://graph.facebook.com/${credentials.graphVersion}`,
                    id,
                    credentials.accessToken,
                )) === 'PUBLISHED'
            )
                return publishedContainer(id);
            return providerUnavailable('Instagram nije potvrdio objavu.');
        }
        if (Date.now() - state.startedAt >= instagramProcessingWindow)
            return preparationFailed(
                'Instagram u pet minuta nije potvrdio završetak obrade. Objava nije poslana. Pokušaj ponovno.',
            );
        if (isSocialPublishError(credentials)) return credentials;
        return this.advance(
            input,
            credentials,
            state.containerIds,
            state.startedAt,
            beforePublish,
        );
    }

    private async advance(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        ids: string[],
        startedAt: number,
        beforePublish?: (containerId: string) => Promise<void>,
    ): Promise<SocialDeliveryResult> {
        const baseUrl = `https://graph.facebook.com/${credentials.graphVersion}`;
        const statuses = await Promise.all(
            ids.map((id) =>
                this.checkContainer(baseUrl, id, credentials.accessToken),
            ),
        );
        if (ids.length === 1 && statuses[0] === 'PUBLISHED')
            return publishedContainer(ids[0]);
        if (statuses.includes('PUBLISHED'))
            return providerUnavailable(
                'Instagram prijavljuje da je medij već objavljen.',
            );
        if (statuses.includes('ERROR'))
            return preparationFailed(
                'Instagram nije mogao obraditi medij. Objava nije poslana. Provjeri format i dostupnost datoteke.',
            );
        if (statuses.includes('EXPIRED'))
            return preparationFailed(
                'Isteklo je vrijeme za objavu medija na Instagramu. Objava nije poslana. Pokušaj ponovno.',
            );
        if (statuses.includes('DENIED'))
            return preparationFailed(
                'Instagram je odbio provjeru obrade. Objava nije poslana. Provjeri dozvole računa.',
            );
        if (!statuses.every((status) => status === 'FINISHED')) {
            if (
                new Set(ids).size !== ids.length ||
                !ids.every((id) => /^\d{1,32}$/.test(id))
            )
                return preparationFailed(
                    'Instagram nije vratio valjanu oznaku medija. Objava nije poslana.',
                );
            return {
                ok: true,
                processing: {
                    containerIds: ids,
                    startedAt,
                    phase: statuses.every(
                        (status) =>
                            status === 'FINISHED' || status === 'IN_PROGRESS',
                    )
                        ? 'processing'
                        : 'unavailable',
                },
            };
        }

        if (ids.length > 1) {
            const parent = await this.assembleCarousel(
                input,
                credentials,
                baseUrl,
                ids,
            );
            if (!parent.ok) return parent;
            return this.advance(
                input,
                credentials,
                parent.containerIds,
                startedAt,
                beforePublish,
            );
        }
        // Persist the irreversible boundary before contacting media_publish.
        // Lost responses and crashed workers must not cause another POST.
        const containerId = ids[0];
        await beforePublish?.(containerId);
        const publishPayload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/media_publish`,
            params: new URLSearchParams({
                creation_id: containerId,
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
                mediaContainerId: containerId,
                graphVersion: credentials.graphVersion,
            },
        });
    }

    private async checkContainer(
        baseUrl: string,
        id: string,
        accessToken: string,
    ) {
        const url = `${baseUrl}/${encodeURIComponent(id)}?fields=status_code`;
        const response = await readMetaResponse(
            this.fetchImpl,
            url,
            accessToken,
        );
        if (response?.status === 401 || response?.status === 403)
            return 'DENIED';
        if (
            !response?.ok ||
            !isRecord(response.payload) ||
            response.payload.error
        )
            return null;
        if ('id' in response.payload && response.payload.id !== id) return null;
        return getString(response.payload, 'status_code');
    }

    private async createContainer(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<ContainerResult> {
        if (input.postType === 'carousel') {
            return await this.createCarouselItems(input, credentials, baseUrl);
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
        if (isSocialPublishError(payload)) return creationError(payload);

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerIds: [containerId] }
            : creationError();
    }

    private async createCarouselItems(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<ContainerResult> {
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
            if (isSocialPublishError(childPayload))
                return creationError(childPayload);

            const childContainerId = getMetaCreatedId(childPayload);
            if (!childContainerId) return creationError();
            childContainerIds.push(childContainerId);
        }

        return { ok: true, containerIds: childContainerIds };
    }

    private async assembleCarousel(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
        childContainerIds: string[],
    ): Promise<ContainerResult> {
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
        if (isSocialPublishError(payload)) return creationError(payload);

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerIds: [containerId] }
            : creationError();
    }
}

function publishedContainer(id: string): SocialDeliveryResult {
    return {
        ok: true,
        providerPostId: null,
        permalink: '',
        metadata: { mediaContainerId: id, status: 'PUBLISHED' },
    };
}

// A failed container request cannot have published a post, even on timeout.
function creationError(error?: SocialPublishError) {
    if (error?.code === 'auth_failed' || error?.code === 'rate_limited')
        return error;
    return preparationFailed(
        'Instagram nije pripremio medij za objavu. Objava nije poslana. Provjeri datoteku i pokušaj ponovno.',
    );
}

function isSocialPublishError(value: unknown): value is SocialPublishError {
    return Boolean(value && typeof value === 'object' && 'ok' in value);
}
