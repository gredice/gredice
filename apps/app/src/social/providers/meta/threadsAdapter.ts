import 'server-only';
import { setTimeout as delay } from 'node:timers/promises';

import {
    readSocialProviderEnv,
    readSocialProviderRuntimeConfig,
    resolveConfiguredDestination,
} from '../config';
import {
    type FetchLike,
    getString,
    invalidRequest,
    mapHttpProviderError,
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
    readMetaResponse,
} from './metaGraph';

const THREADS_BASE_URL = 'https://graph.threads.net/v1.0';

export class ThreadsProviderAdapter implements SocialProviderAdapter {
    readonly name = 'threads' as const;
    constructor(
        private readonly fetchImpl: FetchLike = fetch,
        private readonly wait: (ms: number) => Promise<void> = delay,
    ) {}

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
        const config = readSocialProviderRuntimeConfig(this.name, {
            providerAccountKey: input.providerAccountKey,
        });
        if (!config.enabled) return providerDisabled(this.name);

        const accessToken = readSocialProviderEnv(this.name, 'ACCESS_TOKEN', {
            providerAccountKey: input.providerAccountKey,
        });
        if (!accessToken) {
            return {
                ok: false,
                code: 'missing_credentials',
                message: 'Threads access token is missing.',
                retriable: false,
            };
        }

        const destination = resolveConfiguredDestination(
            this.name,
            input.destination,
            config,
        );
        if (!destination.ok) {
            return {
                ok: false,
                code: destination.code,
                message: destination.message,
                retriable: false,
            };
        }

        const container = await this.createContainer(
            input,
            destination.destination,
            accessToken,
        );
        if (!container.ok) return container;

        if (input.mediaUrls?.length) {
            const error = await this.waitForContainer(
                container.containerId,
                accessToken,
            );
            if (error) return error;
        }

        const publishPayload = await this.postForm(
            `${THREADS_BASE_URL}/${destination.destination}/threads_publish`,
            new URLSearchParams({
                creation_id: container.containerId,
                access_token: accessToken,
            }),
        );
        if (isSocialPublishError(publishPayload)) {
            if (publishPayload.details?.errorCode === '24')
                return {
                    ...publishPayload,
                    message:
                        'Threads nije pronašao pripremljenu objavu pri slanju. Provjeri profil prije ponovnog pokušaja.',
                };
            return publishPayload;
        }

        const providerPostId = getMetaCreatedId(publishPayload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl: THREADS_BASE_URL,
                  objectId: providerPostId,
                  accessToken,
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: destination.destination,
                mediaContainerId: container.containerId,
            },
        });
    }

    // Only poll the container. A lost response to threads_publish must never
    // cause a second publish request.
    private async waitForContainer(
        id: string,
        accessToken: string,
    ): Promise<SocialPublishError | null> {
        const url = `${THREADS_BASE_URL}/${encodeURIComponent(id)}?fields=status`;
        for (const ms of [0, 1000, 3000, 7000, 14000, 20000, 25000]) {
            if (ms) await this.wait(ms);
            const response = await readMetaResponse(
                this.fetchImpl,
                url,
                accessToken,
            );
            if (!response || response.status >= 500) continue;
            if (!response.ok) {
                const error = mapHttpProviderError(
                    this.name,
                    response.status,
                    response.payload,
                );
                // A new container may not be visible on the first read.
                if (
                    response.status === 400 &&
                    error.details?.errorCode === '24'
                )
                    continue;
                return error;
            }
            const status = getString(response.payload, 'status');
            if (status === 'FINISHED') return null;
            if (status === 'ERROR' || status === 'EXPIRED')
                return invalidRequest(
                    'Threads nije mogao obraditi medij. Provjeri format i dostupnost datoteke.',
                    { errorType: status },
                );
            if (status !== 'IN_PROGRESS')
                return providerUnavailable(
                    'Threads nije potvrdio stanje medija.',
                );
        }
        return {
            ok: false,
            code: 'media_not_ready',
            message:
                'Threads nije na vrijeme potvrdio obradu medija. Objava nije poslana. Pokušaj ponovno kasnije.',
            retriable: true,
        };
    }

    private async createContainer(
        input: SocialPostInput,
        destination: string,
        accessToken: string,
    ): Promise<{ ok: true; containerId: string } | SocialPublishError> {
        if (input.postType === 'carousel') {
            return await this.createCarouselContainer(
                input,
                destination,
                accessToken,
            );
        }

        const params = new URLSearchParams({ access_token: accessToken });
        const text = [input.body || input.title, input.url]
            .filter(Boolean)
            .join('\n');
        if (text) params.set('text', text);

        const media = input.mediaUrls?.[0];
        if (media?.type === 'image') {
            params.set('media_type', 'IMAGE');
            params.set('image_url', media.url);
        } else if (media?.type === 'video') {
            params.set('media_type', 'VIDEO');
            params.set('video_url', media.url);
        } else {
            if (!text) {
                return invalidRequest(
                    'Threads text posts require body text or a URL.',
                );
            }
            params.set('media_type', 'TEXT');
        }

        const payload = await this.postForm(
            `${THREADS_BASE_URL}/${destination}/threads`,
            params,
        );
        if (isSocialPublishError(payload)) return payload;

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerId }
            : {
                  ok: false,
                  code: 'provider_unavailable',
                  message: 'Threads container creation returned no id.',
                  retriable: true,
              };
    }

    private async createCarouselContainer(
        input: SocialPostInput,
        destination: string,
        accessToken: string,
    ): Promise<{ ok: true; containerId: string } | SocialPublishError> {
        const mediaUrls = input.mediaUrls ?? [];
        if (mediaUrls.length < 2) {
            return invalidRequest(
                'Threads carousel publishing requires at least two media URLs.',
            );
        }

        const childIds: string[] = [];
        for (const media of mediaUrls) {
            const params = new URLSearchParams({
                access_token: accessToken,
                is_carousel_item: 'true',
                media_type: media.type === 'video' ? 'VIDEO' : 'IMAGE',
            });
            params.set(
                media.type === 'video' ? 'video_url' : 'image_url',
                media.url,
            );

            const childPayload = await this.postForm(
                `${THREADS_BASE_URL}/${destination}/threads`,
                params,
            );
            if (isSocialPublishError(childPayload)) return childPayload;

            const childId = getMetaCreatedId(childPayload);
            if (!childId) {
                return {
                    ok: false,
                    code: 'provider_unavailable',
                    message: 'Threads carousel item returned no id.',
                    retriable: true,
                };
            }
            childIds.push(childId);
        }

        const childErrors = await Promise.all(
            childIds.map((id) => this.waitForContainer(id, accessToken)),
        );
        for (const error of childErrors) {
            if (error) return error;
        }

        const params = new URLSearchParams({
            access_token: accessToken,
            media_type: 'CAROUSEL',
            children: childIds.join(','),
        });
        const text = [input.body || input.title, input.url]
            .filter(Boolean)
            .join('\n');
        if (text) params.set('text', text);

        const payload = await this.postForm(
            `${THREADS_BASE_URL}/${destination}/threads`,
            params,
        );
        if (isSocialPublishError(payload)) return payload;

        const containerId = getMetaCreatedId(payload);
        return containerId
            ? { ok: true, containerId }
            : {
                  ok: false,
                  code: 'provider_unavailable',
                  message: 'Threads carousel creation returned no id.',
                  retriable: true,
              };
    }

    private async postForm(url: string, params: URLSearchParams) {
        return postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url,
            params,
        });
    }
}

function isSocialPublishError(value: unknown): value is SocialPublishError {
    return Boolean(value && typeof value === 'object' && 'ok' in value);
}
