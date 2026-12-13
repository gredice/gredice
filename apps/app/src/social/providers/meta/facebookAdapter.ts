import 'server-only';
import { tryBufferPublish } from '../buffer/bufferPublishing';

import { readSocialProviderRuntimeConfig } from '../config';
import {
    type FetchLike,
    getString,
    invalidRequest,
    isRecord,
    mapHttpProviderError,
    providerDisabled,
    providerUnavailable,
    readJsonResponse,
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
    type MetaProviderCredentials,
    normalizeMetaPublishResult,
    postMetaForm,
    readMetaProviderCredentials,
} from './metaGraph';

export class FacebookProviderAdapter implements SocialProviderAdapter {
    readonly name = 'facebook' as const;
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

        const baseUrl = `https://graph.facebook.com/${credentials.graphVersion}`;
        if (input.postType === 'image' || input.postType === 'carousel') {
            return await this.publishImagePost(input, credentials, baseUrl);
        }
        if (input.postType === 'reel' || input.postType === 'story')
            return this.publishReelOrStory(input, credentials, baseUrl);
        if (input.postType === 'video') {
            return await this.publishVideoPost(input, credentials, baseUrl);
        }

        return await this.publishFeedPost(input, credentials, baseUrl);
    }

    private async publishFeedPost(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<SocialPublishResult> {
        const message = input.body || input.title;
        if (!message && !input.url) {
            return invalidRequest(
                'Facebook text and link posts require body text or a URL.',
            );
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
        });
        if (message) params.set('message', message);
        if (input.url) params.set('link', input.url);

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/feed`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const providerPostId = getMetaCreatedId(payload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl,
                  objectId: providerPostId,
                  accessToken: credentials.accessToken,
                  field: 'permalink_url',
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: credentials.destination,
                graphVersion: credentials.graphVersion,
            },
        });
    }

    private async publishImagePost(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<SocialPublishResult> {
        const mediaUrls = input.mediaUrls ?? [];
        if (!mediaUrls.length) {
            return invalidRequest(
                'Facebook image publishing requires at least one image URL.',
            );
        }
        if (mediaUrls.some((media) => media.type === 'video')) {
            return invalidRequest(
                'Facebook image publishing cannot include video media.',
            );
        }

        if (mediaUrls.length > 1 || input.postType === 'carousel') {
            return await this.publishMultiImagePost(
                input,
                credentials,
                baseUrl,
            );
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
            url: mediaUrls[0]?.url ?? '',
        });
        const caption = input.body || input.title;
        if (caption) params.set('caption', caption);

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/photos`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const providerPostId = getMetaCreatedId(payload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl,
                  objectId: providerPostId,
                  accessToken: credentials.accessToken,
                  field: 'permalink_url',
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: credentials.destination,
                graphVersion: credentials.graphVersion,
            },
        });
    }

    private async publishMultiImagePost(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<SocialPublishResult> {
        const attachedMediaIds: string[] = [];
        for (const media of input.mediaUrls ?? []) {
            const uploadPayload = await postMetaForm({
                provider: this.name,
                fetchImpl: this.fetchImpl,
                url: `${baseUrl}/${credentials.destination}/photos`,
                params: new URLSearchParams({
                    access_token: credentials.accessToken,
                    published: 'false',
                    url: media.url,
                }),
            });
            if (isSocialPublishError(uploadPayload)) return uploadPayload;

            const mediaId = getMetaCreatedId(uploadPayload);
            if (!mediaId) {
                return {
                    ok: false,
                    code: 'provider_unavailable',
                    message:
                        'Facebook unpublished photo upload returned no id.',
                    retriable: true,
                };
            }
            attachedMediaIds.push(mediaId);
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
        });
        const message = input.body || input.title;
        if (message) params.set('message', message);
        attachedMediaIds.forEach((mediaId, index) => {
            params.set(
                `attached_media[${index}]`,
                JSON.stringify({ media_fbid: mediaId }),
            );
        });

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/feed`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const providerPostId = getMetaCreatedId(payload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl,
                  objectId: providerPostId,
                  accessToken: credentials.accessToken,
                  field: 'permalink_url',
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: credentials.destination,
                graphVersion: credentials.graphVersion,
                attachedMediaIds,
            },
        });
    }

    // Stories must never become regular Page feed posts. Both video formats
    // use a hosted upload followed by exactly one finish request.
    private async publishReelOrStory(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<SocialPublishResult> {
        const story = input.postType === 'story';
        const media = input.mediaUrls?.[0];
        if (
            !media ||
            input.mediaUrls?.length !== 1 ||
            (!story && media.type !== 'video')
        )
            return invalidRequest(
                'Odaberi jedan video za Reel ili jednu fotografiju ili video za priču.',
            );
        const { accessToken, destination, graphVersion } = credentials;
        const post = (edge: string, fields: Record<string, string>) =>
            postMetaForm({
                provider: this.name,
                fetchImpl: this.fetchImpl,
                url: `${baseUrl}/${destination}/${edge}`,
                params: new URLSearchParams({
                    access_token: accessToken,
                    ...fields,
                }),
            });
        let result: unknown;
        let videoId: string | undefined;
        if (media.type === 'image') {
            const photo = await post('photos', {
                published: 'false',
                url: media.url,
            });
            if (isSocialPublishError(photo)) return photo;
            const photoId = getMetaCreatedId(photo);
            if (!photoId)
                return providerUnavailable(
                    'Facebook nije potvrdio prijenos fotografije.',
                );
            result = await post('photo_stories', { photo_id: photoId });
        } else {
            const edge = story ? 'video_stories' : 'video_reels';
            const session = await post(edge, { upload_phase: 'start' });
            if (isSocialPublishError(session)) return session;
            videoId = getString(session, 'video_id');
            if (!videoId || !/^\d+$/.test(videoId))
                return providerUnavailable(
                    'Facebook nije vratio ID videozapisa.',
                );
            // Use the fixed Meta upload host, never a URL supplied by a response.
            const upload = await this.uploadHostedVideo(
                credentials,
                videoId,
                media.url,
            );
            if (upload) return upload;
            const fields: Record<string, string> = {
                upload_phase: 'finish',
                video_id: videoId,
            };
            if (!story) {
                fields.video_state = 'PUBLISHED';
                fields.description = input.body || input.title;
            }
            result = await post(edge, fields);
        }
        if (isSocialPublishError(result)) return result;
        if (!isRecord(result) || result.success !== true)
            return providerUnavailable('Facebook nije potvrdio slanje.');
        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId: story ? getString(result, 'post_id') : videoId,
            metadata: {
                destination,
                graphVersion,
                submittedAs: input.postType,
            },
        });
    }

    private async uploadHostedVideo(
        credentials: MetaProviderCredentials,
        videoId: string,
        mediaUrl: string,
    ) {
        try {
            const response = await this.fetchImpl(
                `https://rupload.facebook.com/video-upload/${credentials.graphVersion}/${videoId}`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `OAuth ${credentials.accessToken}`,
                        file_url: mediaUrl,
                    },
                    redirect: 'error',
                },
            );
            const payload = await readJsonResponse(response);
            if (!response.ok)
                return mapHttpProviderError(
                    this.name,
                    response.status,
                    payload,
                );
            if (isRecord(payload) && payload.success === true) return null;
        } catch {
            return providerUnavailable(
                'Prijenos videozapisa na Facebook nije uspio.',
            );
        }
        return providerUnavailable(
            'Facebook nije potvrdio prijenos videozapisa.',
        );
    }

    private async publishVideoPost(
        input: SocialPostInput,
        credentials: MetaProviderCredentials,
        baseUrl: string,
    ): Promise<SocialPublishResult> {
        const media = input.mediaUrls?.find((entry) => entry.type === 'video');
        if (!media) {
            return invalidRequest(
                'Facebook video publishing requires one video URL.',
            );
        }

        const params = new URLSearchParams({
            access_token: credentials.accessToken,
            file_url: media.url,
        });
        const description = input.body || input.title;
        if (description) params.set('description', description);

        const payload = await postMetaForm({
            provider: this.name,
            fetchImpl: this.fetchImpl,
            url: `${baseUrl}/${credentials.destination}/videos`,
            params,
        });
        if (isSocialPublishError(payload)) return payload;

        const providerPostId = getMetaCreatedId(payload);
        const permalink = providerPostId
            ? await getMetaPermalink({
                  fetchImpl: this.fetchImpl,
                  baseUrl,
                  objectId: providerPostId,
                  accessToken: credentials.accessToken,
                  field: 'permalink_url',
              })
            : '';

        return normalizeMetaPublishResult({
            provider: this.name,
            providerPostId,
            permalink,
            metadata: {
                destination: credentials.destination,
                graphVersion: credentials.graphVersion,
                submittedAs: 'video',
            },
        });
    }
}

function isSocialPublishError(value: unknown): value is SocialPublishError {
    return Boolean(value && typeof value === 'object' && 'ok' in value);
}
