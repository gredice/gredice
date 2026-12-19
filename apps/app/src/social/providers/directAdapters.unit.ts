import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSocialSetup } from './config.ts';

import {
    createSocialProviderAdapter,
    FacebookProviderAdapter,
    GoogleBusinessProviderAdapter,
    InstagramProviderAdapter,
    LinkedInProviderAdapter,
    readSocialProviderEnv,
    type SocialPostInput,
    socialProviderDefinitions,
    ThreadsProviderAdapter,
    TikTokProviderAdapter,
    WhatsAppProviderAdapter,
    XProviderAdapter,
} from './index.ts';
import { checkMetaDestination } from './meta/checkMetaDestination.ts';

function jsonResponse(
    body: unknown,
    status = 200,
    headers?: Record<string, string>,
): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'content-type': 'application/json',
            ...headers,
        },
    });
}

async function withEnv<T>(
    env: Record<string, string>,
    callback: () => Promise<T> | T,
): Promise<T> {
    const oldValues = new Map<string, string | undefined>();
    for (const [key, value] of Object.entries(env)) {
        oldValues.set(key, process.env[key]);
        process.env[key] = value;
    }
    try {
        return await callback();
    } finally {
        for (const [key, value] of oldValues) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    }
}

test('createSocialProviderAdapter returns a direct adapter for every provider', () => {
    for (const definition of socialProviderDefinitions) {
        const adapter = createSocialProviderAdapter(definition.name);
        assert.equal(adapter.constructor.name.startsWith('Generic'), false);
        assert.equal(adapter.name, definition.name);
    }
});

test('readSocialProviderEnv prefers account-specific direct credentials', () => {
    const accessToken = readSocialProviderEnv('instagram', 'ACCESS_TOKEN', {
        providerAccountKey: 'brand-main',
        env: {
            SOCIAL_PROVIDER_INSTAGRAM_ACCESS_TOKEN: 'fallback',
            SOCIAL_PROVIDER_INSTAGRAM_BRAND_MAIN_ACCESS_TOKEN: 'account-token',
        },
    });

    assert.equal(accessToken, 'account-token');
});

for (const provider of ['facebook', 'instagram'] as const) {
    const prefix = `SOCIAL_PROVIDER_${provider.toUpperCase()}_BRAND_`;
    const options = {
        providerAccountKey: 'brand',
        env: {
            [`${prefix}ACCESS_TOKEN`]: 'page-secret',
            [`${prefix}GRAPH_VERSION`]: 'v27.0',
            [`${prefix}ALLOWED_DESTINATIONS`]: '123',
            [`${prefix}PUBLISH_VIA`]: 'direct',
            [`${prefix}BUFFER_KEY_PROVIDER`]: 'tiktok',
            SOCIAL_PROVIDER_TIKTOK_BRAND_BUFFER_API_KEY: 'buffer-secret',
        },
    };
    test(`${provider} checks only the configured Graph destination without publishing or using Buffer`, async () => {
        const calls: { url: string; init?: RequestInit }[] = [];
        const facebook = provider === 'facebook';
        const result = await checkMetaDestination(
            provider,
            '123',
            options,
            async (url, init) => {
                calls.push({ url: String(url), init });
                return jsonResponse(
                    facebook
                        ? { id: '123', can_post: true }
                        : {
                              data: [
                                  {
                                      quota_usage: 0,
                                      config: { quota_total: 100 },
                                  },
                              ],
                          },
                );
            },
        );
        assert.equal(result.ok, true);
        if (facebook) assert.match(result.message, /pages_show_list/);
        assert.equal(calls.length, 1);
        const { url, init } = calls[0];
        const path = facebook
            ? 'me?fields=id,can_post'
            : '123/content_publishing_limit?fields=quota_usage,config';
        assert.equal(url, `https://graph.facebook.com/v27.0/${path}`);
        assert.equal(init?.method, 'GET');
        assert.equal(init?.body, undefined);
        assert.equal(init?.cache, 'no-store');
        assert.equal(init?.redirect, 'error');
        assert.equal(
            new Headers(init?.headers).get('authorization'),
            'Bearer page-secret',
        );
        assert.doesNotMatch(JSON.stringify(result), /secret|123/);
    });

    test(`${provider} refuses unsafe or unconfigured Meta probes before fetching`, async () => {
        let calls = 0;
        for (const [destination, field, value] of [
            ['456', 'ALLOWED_DESTINATIONS', '123'],
            ['123', 'ALLOWED_DESTINATIONS', ''],
            ['123/feed', 'ALLOWED_DESTINATIONS', '123/feed'],
            ['123', 'PUBLISH_VIA', 'buffer'],
            ['123', 'ACCESS_TOKEN', ''],
        ]) {
            const result = await checkMetaDestination(
                provider,
                destination,
                {
                    ...options,
                    env: { ...options.env, [prefix + field]: value },
                },
                async () => {
                    calls++;
                    return jsonResponse({});
                },
            );
            assert.equal(result.ok, false);
        }
        assert.equal(calls, 0);
    });

    test(`${provider} fails closed on identity, permission, quota or transport errors`, async () => {
        for (const reply of [
            { id: '456', can_post: true },
            { id: '123', can_post: false },
            { id: '123' },
            { data: [{ quota_usage: 100, config: { quota_total: 100 } }] },
            { data: [{ quota_usage: 0 }] },
            { error: { message: 'page-secret' } },
            null,
        ]) {
            const result = await checkMetaDestination(
                provider,
                '123',
                options,
                async () => {
                    if (!reply) throw new Error('page-secret');
                    return jsonResponse(reply, 'error' in reply ? 403 : 200);
                },
            );
            assert.equal(result.ok, false);
            assert.doesNotMatch(JSON.stringify(result), /secret|456/);
        }
    });
}

test('Instagram adapter creates and publishes a media container', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_INSTAGRAM_ENABLED: 'true',
            SOCIAL_PROVIDER_INSTAGRAM_ACCESS_TOKEN: 'ig-token',
            SOCIAL_PROVIDER_INSTAGRAM_DEFAULT_PUBLISH_VIA: 'direct',
            SOCIAL_PROVIDER_INSTAGRAM_DEFAULT_BUFFER_KEY_PROVIDER: 'tiktok',
            SOCIAL_PROVIDER_TIKTOK_DEFAULT_BUFFER_API_KEY: 'buffer-secret',
            SOCIAL_PROVIDER_INSTAGRAM_DEFAULT_DESTINATION: '17841400000000000',
            SOCIAL_PROVIDER_INSTAGRAM_ALLOWED_DESTINATIONS: '17841400000000000',
        },
        async () => {
            const calls: string[] = [];
            const adapter = new InstagramProviderAdapter(async (url) => {
                const requestUrl = url.toString();
                calls.push(requestUrl);
                if (requestUrl.includes('/ig_container_1')) {
                    return jsonResponse({ status_code: 'FINISHED' });
                }
                if (requestUrl.includes('/media_publish')) {
                    return jsonResponse({ id: 'ig_media_1' });
                }
                if (requestUrl.includes('/ig_media_1')) {
                    return jsonResponse({
                        permalink: 'https://instagram.com/p/ig_media_1',
                    });
                }
                return jsonResponse({ id: 'ig_container_1' });
            });

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'image',
                title: '',
                body: 'Caption',
                mediaUrls: [
                    {
                        url: 'https://gredice.com/photo.jpg',
                        type: 'image',
                    },
                ],
            });

            assert.equal(result.ok, true);
            if (result.ok) {
                assert.equal(result.providerPostId, 'ig_media_1');
            }
            assert.equal(calls.length, 4);
            assert.ok(
                calls.every(
                    (url) => new URL(url).hostname === 'graph.facebook.com',
                ),
            );
        },
    );
});

test('direct Instagram stories publish exactly one asset as STORIES without a feed caption', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_INSTAGRAM_STORY_ENABLED: 'true',
            SOCIAL_PROVIDER_INSTAGRAM_STORY_PUBLISH_VIA: 'direct',
            SOCIAL_PROVIDER_INSTAGRAM_STORY_ACCESS_TOKEN: 'fixture',
            SOCIAL_PROVIDER_INSTAGRAM_STORY_DEFAULT_DESTINATION: '12345',
        },
        async () => {
            const requests: URLSearchParams[] = [];
            const adapter = new InstagramProviderAdapter(async (_url, init) => {
                if (init?.body instanceof URLSearchParams)
                    requests.push(init.body);
                return jsonResponse({ id: 'fixture', status_code: 'FINISHED' });
            });
            const photo = {
                url: 'https://example.com/1.jpg',
                type: 'image',
            } as const;
            const video = {
                url: 'https://example.com/2.mp4',
                type: 'video',
            } as const;
            const publish = (mediaUrls: (typeof photo | typeof video)[]) =>
                adapter.publishPost({
                    providerAccountKey: 'story',
                    postType: 'story',
                    title: 'Title',
                    body: 'Already on asset',
                    mediaUrls,
                });
            assert.equal((await publish([])).ok, false);
            assert.equal((await publish([photo, video])).ok, false);
            assert.equal(requests.length, 0);
            for (const media of [photo, video]) {
                assert.ok((await publish([media])).ok);
                const container = requests.at(-2);
                assert.equal(container?.get('media_type'), 'STORIES');
                assert.equal(container?.get(`${media.type}_url`), media.url);
                assert.equal(container?.has('caption'), false);
                assert.equal(requests.at(-1)?.get('creation_id'), 'fixture');
            }
        },
    );
});

test('a queued direct Facebook story can never become a page video or feed post', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_FACEBOOK_STORY_ENABLED: 'true',
            SOCIAL_PROVIDER_FACEBOOK_STORY_PUBLISH_VIA: 'direct',
            SOCIAL_PROVIDER_FACEBOOK_STORY_ACCESS_TOKEN: 'fixture',
            SOCIAL_PROVIDER_FACEBOOK_STORY_DEFAULT_DESTINATION: '12345',
        },
        async () => {
            const { calls, send } = metaRequests(
                { video_id: '304' },
                { success: true },
                { success: true, post_id: '305' },
            );
            const adapter = new FacebookProviderAdapter(send);
            const result = await adapter.publishPost({
                providerAccountKey: 'story',
                postType: 'story',
                title: '',
                mediaUrls: [
                    { url: 'https://example.com/v.mp4', type: 'video' },
                ],
            });
            assert.ok(result.ok);
            assert.equal(result.metadata?.submittedAs, 'story');
            assert.deepEqual(
                calls.map((c) => c.path),
                ['video_stories', '304', 'video_stories'],
            );
        },
    );
});

test('Facebook adapter publishes a direct Page feed post', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_FACEBOOK_ENABLED: 'true',
            SOCIAL_PROVIDER_FACEBOOK_ACCESS_TOKEN: 'fb-token',
            SOCIAL_PROVIDER_FACEBOOK_DEFAULT_PUBLISH_VIA: 'direct',
            SOCIAL_PROVIDER_FACEBOOK_DEFAULT_BUFFER_KEY_PROVIDER: 'tiktok',
            SOCIAL_PROVIDER_TIKTOK_DEFAULT_BUFFER_API_KEY: 'buffer-secret',
            SOCIAL_PROVIDER_FACEBOOK_DEFAULT_DESTINATION: '12345',
            SOCIAL_PROVIDER_FACEBOOK_ALLOWED_DESTINATIONS: '12345',
        },
        async () => {
            const adapter = new FacebookProviderAdapter(async (url) => {
                const requestUrl = url.toString();
                assert.equal(
                    new URL(requestUrl).hostname,
                    'graph.facebook.com',
                );
                if (requestUrl.includes('/fb_post_1')) {
                    return jsonResponse({
                        permalink_url: 'https://facebook.com/fb_post_1',
                    });
                }
                return jsonResponse({ id: 'fb_post_1' });
            });

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'text',
                title: '',
                body: 'Facebook update',
            });

            assert.equal(result.ok, true);
            if (result.ok) {
                assert.equal(result.providerPostId, 'fb_post_1');
            }
        },
    );
});

const directMetaEnv = {
    SOCIAL_PROVIDER_FACEBOOK_BRAND_ENABLED: 'true',
    SOCIAL_PROVIDER_FACEBOOK_BRAND_PUBLISH_VIA: 'direct',
    SOCIAL_PROVIDER_FACEBOOK_BRAND_ACCESS_TOKEN: 'page-token',
    SOCIAL_PROVIDER_FACEBOOK_BRAND_ALLOWED_DESTINATIONS: '123',
    SOCIAL_PROVIDER_INSTAGRAM_BRAND_ENABLED: 'true',
    SOCIAL_PROVIDER_INSTAGRAM_BRAND_PUBLISH_VIA: 'direct',
    SOCIAL_PROVIDER_INSTAGRAM_BRAND_ACCESS_TOKEN: 'page-token',
    SOCIAL_PROVIDER_INSTAGRAM_BRAND_ALLOWED_DESTINATIONS: '456',
};
const clip = { type: 'video', url: 'https://gredice.com/clip.mp4' } as const;
const photo = { type: 'image', url: 'https://gredice.com/photo.jpg' } as const;

function metaRequests(...replies: unknown[]) {
    const calls: {
        host: string;
        path: string;
        headers: Headers;
        params: URLSearchParams;
    }[] = [];
    const send: typeof fetch = async (input, init) => {
        const url = new URL(String(input));
        calls.push({
            host: url.hostname,
            path: url.pathname.split('/').at(-1) ?? '',
            headers: new Headers(init?.headers),
            params:
                init?.body instanceof URLSearchParams
                    ? init.body
                    : url.searchParams,
        });
        return jsonResponse(replies.shift());
    };
    return { calls, send };
}

test('direct Facebook photo Stories upload unpublished photos and never post to the feed', async () => {
    await withEnv(directMetaEnv, async () => {
        const { calls, send } = metaRequests(
            { id: '100' },
            { success: true, post_id: '200' },
        );
        const result = await new FacebookProviderAdapter(send).publishPost({
            providerAccountKey: 'brand',
            destination: '123',
            postType: 'story',
            title: '',
            mediaUrls: [photo],
        });
        assert.ok(result.ok);
        assert.equal(result.providerPostId, '200');
        assert.deepEqual(
            calls.map((c) => c.path),
            ['photos', 'photo_stories'],
        );
        assert.equal(calls[0].params.get('published'), 'false');
        assert.equal(calls[1].params.get('photo_id'), '100');
    });
});

for (const postType of ['reel', 'story'] as const) {
    test(`Facebook ${postType} uses its own upload session and only finishes successful uploads`, async () => {
        await withEnv(directMetaEnv, async () => {
            for (const success of [true, false]) {
                const { calls, send } = metaRequests(
                    { video_id: '100', upload_url: 'https://example.com/' },
                    { success },
                    { success: true, post_id: '200' },
                );
                const result = await new FacebookProviderAdapter(
                    send,
                ).publishPost({
                    providerAccountKey: 'brand',
                    destination: '123',
                    postType,
                    title: 'Berba',
                    mediaUrls: [clip],
                });
                assert.equal(result.ok, success);
                const edge =
                    postType === 'story' ? 'video_stories' : 'video_reels';
                assert.equal(calls[0].path, edge);
                assert.equal(calls[0].params.get('upload_phase'), 'start');
                assert.equal(calls[1].host, 'rupload.facebook.com');
                assert.equal(calls[1].headers.get('file_url'), clip.url);
                assert.equal(
                    calls[1].headers.get('authorization'),
                    'OAuth page-token',
                );
                assert.equal(calls.length, success ? 3 : 2);
                if (!result.ok) continue;
                assert.equal(calls[2].path, edge);
                assert.equal(calls[2].params.get('upload_phase'), 'finish');
                assert.equal(
                    calls[2].params.get('video_state'),
                    postType === 'reel' ? 'PUBLISHED' : null,
                );
                assert.equal(
                    result.providerPostId,
                    postType === 'story' ? '200' : '100',
                );
            }
        });
    });
}

test('Facebook identifies the missing Page video permission before uploading a Reel', async () => {
    await withEnv(directMetaEnv, async () => {
        const calls: string[] = [];
        const adapter = new FacebookProviderAdapter(async (url) => {
            calls.push(new URL(String(url)).pathname);
            return jsonResponse(
                {
                    error: {
                        code: 200,
                        message:
                            '(#200) Subject does not have permission to post videos on this target, due to lack of pages_show_list permission.',
                        fbtrace_id: 'trace',
                    },
                },
                403,
            );
        });
        const result = await adapter.publishPost({
            providerAccountKey: 'brand',
            destination: '123',
            postType: 'reel',
            title: 'Berba',
            mediaUrls: [clip],
        });
        assert.ok(!result.ok);
        assert.equal(result.code, 'auth_failed');
        assert.equal(result.retriable, false);
        assert.match(result.message, /pages_show_list/);
        assert.doesNotMatch(result.message, /Subject|trace|page-token/);
        assert.equal(result.details?.providerErrorId, 'trace');
        assert.equal(calls.length, 1);
        assert.match(calls[0], /\/123\/video_reels$/);
    });
});

test('direct Instagram video waits for processing and publishes a Reel exactly once', async () => {
    await withEnv(directMetaEnv, async () => {
        const { calls, send } = metaRequests(
            { id: '100' },
            { status_code: 'IN_PROGRESS' },
            { status_code: 'FINISHED' },
            { id: '200' },
            { permalink: 'https://instagram.com/p/200' },
        );
        const input: SocialPostInput = {
            providerAccountKey: 'brand',
            destination: '456',
            postType: 'video',
            title: 'Berba',
            mediaUrls: [clip],
        };
        const adapter = new InstagramProviderAdapter(send);
        const upload = await adapter.publishPost(input);
        assert.ok('processing' in upload);
        const result = await adapter.resume(
            input,
            upload.processing,
            async () => {},
        );
        assert.ok(result.ok);
        assert.deepEqual(
            calls.map((c) => c.path),
            ['media', '100', '100', 'media_publish', '200'],
        );
        assert.equal(calls[0].params.get('media_type'), 'REELS');
        assert.equal(calls[0].params.get('share_to_feed'), 'true');
        assert.equal(calls[1].params.get('fields'), 'status_code');
        assert.equal(
            calls[1].headers.get('authorization'),
            'Bearer page-token',
        );
        assert.equal(calls[3].params.get('creation_id'), '100');
        assert.equal(calls[4].params.has('access_token'), false);
    });
});

test('Instagram never publishes a failed Story or assembles an unready carousel', async () => {
    await withEnv(directMetaEnv, async () => {
        const story = metaRequests({ id: '100' }, { status_code: 'ERROR' });
        const input = {
            providerAccountKey: 'brand',
            destination: '456',
            title: 'Berba',
        };
        const result = await new InstagramProviderAdapter(
            story.send,
        ).publishPost({ ...input, postType: 'story', mediaUrls: [clip] });
        assert.equal(result.ok, false);
        assert.equal(story.calls[0].params.get('media_type'), 'STORIES');
        assert.equal(story.calls.length, 2);
        const carousel = metaRequests(
            { id: '100' },
            { id: '101' },
            { status_code: 'FINISHED' },
            { status_code: 'EXPIRED' },
        );
        const batch = await new InstagramProviderAdapter(
            carousel.send,
        ).publishPost({
            ...input,
            postType: 'carousel',
            mediaUrls: [photo, clip],
        });
        assert.equal(batch.ok, false);
        assert.deepEqual(
            carousel.calls.map((c) => c.path),
            ['media', 'media', '100', '101'],
        );
    });
});

test('Google Business adapter creates a local post directly', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_GOOGLE_BUSINESS_ENABLED: 'true',
            SOCIAL_PROVIDER_GOOGLE_BUSINESS_ACCESS_TOKEN: 'google-token',
            SOCIAL_PROVIDER_GOOGLE_BUSINESS_DEFAULT_DESTINATION:
                'accounts/1/locations/2',
            SOCIAL_PROVIDER_GOOGLE_BUSINESS_ALLOWED_DESTINATIONS:
                'accounts/1/locations/2',
        },
        async () => {
            const adapter = new GoogleBusinessProviderAdapter(async () =>
                jsonResponse({
                    name: 'accounts/1/locations/2/localPosts/3',
                    searchUrl: 'https://business.google.com/post/3',
                }),
            );

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'link',
                title: '',
                body: 'Business update',
                url: 'https://gredice.com',
            });

            assert.equal(result.ok, true);
            if (result.ok) {
                assert.equal(
                    result.providerPostId,
                    'accounts/1/locations/2/localPosts/3',
                );
            }
        },
    );
});

test('X adapter uploads media and creates a post', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_X_ENABLED: 'true',
            SOCIAL_PROVIDER_X_ACCESS_TOKEN: 'x-token',
            SOCIAL_PROVIDER_X_DEFAULT_DESTINATION: '@gredice',
            SOCIAL_PROVIDER_X_ALLOWED_DESTINATIONS: '@gredice',
        },
        async () => {
            const calls: string[] = [];
            const adapter = new XProviderAdapter(async (url) => {
                const requestUrl = url.toString();
                calls.push(requestUrl);
                if (requestUrl === 'https://gredice.com/photo.png') {
                    return new Response(new Uint8Array(Buffer.from('image')), {
                        headers: { 'content-type': 'image/png' },
                    });
                }
                if (requestUrl.includes('/media/upload/initialize')) {
                    return jsonResponse({ data: { id: 'media_1' } });
                }
                if (requestUrl.includes('/append')) {
                    return jsonResponse({ data: { expires_at: 1 } });
                }
                if (requestUrl.includes('/finalize')) {
                    return jsonResponse({
                        data: {
                            id: 'media_1',
                            processing_info: { state: 'succeeded' },
                        },
                    });
                }
                return jsonResponse({ data: { id: 'tweet_1' } }, 201);
            });

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'image',
                title: '',
                body: 'X update',
                destination: '@gredice',
                mediaUrls: [
                    {
                        url: 'https://gredice.com/photo.png',
                        type: 'image',
                    },
                ],
            });

            assert.equal(result.ok, true);
            assert.ok(calls.some((call) => call.includes('/2/tweets')));
        },
    );
});

test('TikTok adapter initializes a direct video post', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_TIKTOK_ENABLED: 'true',
            SOCIAL_PROVIDER_TIKTOK_ACCESS_TOKEN: 'tt-token',
            SOCIAL_PROVIDER_TIKTOK_DEFAULT_DESTINATION: '@gredice',
            SOCIAL_PROVIDER_TIKTOK_ALLOWED_DESTINATIONS: '@gredice',
            SOCIAL_PROVIDER_TIKTOK_PRIVACY_LEVEL: 'SELF_ONLY',
        },
        async () => {
            const adapter = new TikTokProviderAdapter(async (url) => {
                const requestUrl = url.toString();
                if (requestUrl.includes('/creator_info/query')) {
                    return jsonResponse({
                        data: {
                            creator_username: 'gredice',
                            privacy_level_options: ['SELF_ONLY'],
                        },
                        error: { code: 'ok' },
                    });
                }
                return jsonResponse({
                    data: { publish_id: 'v_pub_1' },
                    error: { code: 'ok' },
                });
            });

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'reel',
                title: '',
                body: 'TikTok caption',
                mediaUrls: [
                    {
                        url: 'https://gredice.com/video.mp4',
                        type: 'video',
                    },
                ],
            });

            assert.equal(result.ok, true);
            if (result.ok) assert.equal(result.providerPostId, 'v_pub_1');
        },
    );
});

const threadsEnv = {
    SOCIAL_PROVIDER_THREADS_BRAND_ENABLED: 'true',
    SOCIAL_PROVIDER_THREADS_BRAND_ACCESS_TOKEN: 'threads-token',
    SOCIAL_PROVIDER_THREADS_BRAND_ALLOWED_DESTINATIONS: 'me',
};
const threadsVideo = {
    providerAccountKey: 'brand',
    destination: 'me',
    postType: 'video',
    title: 'Berba',
    mediaUrls: [clip],
} satisfies SocialPostInput;

test('Threads waits for a processed video before a single publish and reads the permalink without exposing the token', async () => {
    await withEnv(threadsEnv, async () => {
        const { calls, send } = metaRequests(
            { id: '100' },
            { status: 'IN_PROGRESS' },
            { status: 'IN_PROGRESS' },
            { status: 'FINISHED' },
            { id: '200' },
            { permalink: 'https://threads.net/@gredice/post/200' },
        );
        const waits: number[] = [];
        const result = await new ThreadsProviderAdapter(send, async (ms) => {
            waits.push(ms);
        }).publishPost(threadsVideo);
        assert.ok(result.ok);
        assert.equal(result.permalink, 'https://threads.net/@gredice/post/200');
        assert.deepEqual(
            calls.map((c) => c.path),
            ['threads', '100', '100', '100', 'threads_publish', '200'],
        );
        assert.deepEqual(waits, [1000, 3000]);
        assert.equal(calls[0].params.get('video_url'), clip.url);
        assert.equal(calls[0].params.get('media_type'), 'VIDEO');
        assert.equal(calls[4].params.get('creation_id'), '100');
        for (const index of [1, 2, 3, 5]) {
            assert.equal(calls[index].host, 'graph.threads.net');
            assert.equal(
                calls[index].params.get('fields'),
                index === 5 ? 'permalink' : 'status',
            );
            assert.equal(calls[index].params.has('access_token'), false);
            assert.equal(
                calls[index].headers.get('authorization'),
                'Bearer threads-token',
            );
        }
    });
});

test('Threads retries a missing container on reads only, never on a rejected publish', async () => {
    await withEnv(threadsEnv, async () => {
        const missing = () =>
            jsonResponse(
                {
                    error: {
                        code: 24,
                        message: 'The requested resource does not exist',
                    },
                },
                400,
            );
        const paths: string[] = [];
        const adapter = new ThreadsProviderAdapter(
            async (url, init) => {
                const path = new URL(String(url)).pathname;
                paths.push(`${init?.method} ${path}`);
                if (path.endsWith('/threads'))
                    return jsonResponse({ id: '100' });
                if (paths.length === 2 || path.endsWith('/threads_publish'))
                    return missing();
                return jsonResponse({ status: 'FINISHED' });
            },
            async () => {},
        );
        const result = await adapter.publishPost(threadsVideo);
        assert.ok(!result.ok);
        assert.equal(result.details?.errorCode, '24');
        assert.match(result.message, /pri slanju/);
        assert.deepEqual(paths, [
            'POST /v1.0/me/threads',
            'GET /v1.0/100',
            'GET /v1.0/100',
            'POST /v1.0/me/threads_publish',
        ]);
    });
});

test('Threads never publishes on expired, failed, unexpected or unfinished status', async () => {
    await withEnv(threadsEnv, async () => {
        for (const status of [
            'ERROR',
            'EXPIRED',
            'PUBLISHED',
            undefined,
            'IN_PROGRESS',
        ]) {
            const { calls, send } = metaRequests(
                { id: '100' },
                ...Array(12).fill({ status }),
            );
            const result = await new ThreadsProviderAdapter(
                send,
                async () => {},
            ).publishPost(threadsVideo);
            assert.ok(!result.ok);
            assert.ok(calls.slice(1).every((c) => c.path === '100'));
            if (status === 'IN_PROGRESS') {
                assert.equal(result.code, 'media_not_ready');
                assert.equal(result.retriable, true);
                assert.ok(calls.length > 2 && calls.length < 13);
            } else {
                assert.equal(calls.length, 2);
            }
        }
    });
});

test('Threads waits for each carousel item and the assembled container', async () => {
    await withEnv(threadsEnv, async () => {
        for (const stage of ['child', 'parent', 'ready']) {
            const { calls, send } = metaRequests(
                { id: '1' },
                { id: '2' },
                { status: 'FINISHED' },
                { status: stage === 'child' ? 'ERROR' : 'FINISHED' },
                { id: '3' },
                { status: stage === 'parent' ? 'EXPIRED' : 'FINISHED' },
                { id: '4' },
                { permalink: 'https://threads.net/@gredice/post/4' },
            );
            const result = await new ThreadsProviderAdapter(send).publishPost({
                ...threadsVideo,
                postType: 'carousel',
                mediaUrls: [photo, clip],
            });
            assert.equal(result.ok, stage === 'ready');
            const paths = [
                'threads',
                'threads',
                '1',
                '2',
                'threads',
                '3',
                'threads_publish',
                '4',
            ];
            assert.deepEqual(
                calls.map((c) => c.path),
                paths.slice(
                    0,
                    stage === 'child' ? 4 : stage === 'parent' ? 6 : 8,
                ),
            );
            if (stage === 'ready') {
                assert.equal(calls[4].params.get('children'), '1,2');
                assert.equal(calls[6].params.get('creation_id'), '3');
            }
        }
    });
});

test('Threads never repeats a publish with a lost response', async () => {
    await withEnv(threadsEnv, async () => {
        const { calls, send } = metaRequests(
            { id: '100' },
            { status: 'FINISHED' },
        );
        const result = await new ThreadsProviderAdapter(async (url, init) => {
            const response = await send(url, init);
            if (String(url).endsWith('/threads_publish'))
                throw new Error('lost response');
            return response;
        }).publishPost(threadsVideo);
        assert.ok(!result.ok);
        assert.equal(result.code, 'provider_unavailable');
        assert.deepEqual(
            calls.map((c) => c.path),
            ['threads', '100', 'threads_publish'],
        );
    });
});

test('Threads adapter creates and publishes a text container', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_THREADS_ENABLED: 'true',
            SOCIAL_PROVIDER_THREADS_ACCESS_TOKEN: 'threads-token',
            SOCIAL_PROVIDER_THREADS_DEFAULT_DESTINATION: 'me',
            SOCIAL_PROVIDER_THREADS_ALLOWED_DESTINATIONS: 'me',
        },
        async () => {
            const adapter = new ThreadsProviderAdapter(async (url) => {
                const requestUrl = url.toString();
                if (requestUrl.includes('/threads_publish')) {
                    return jsonResponse({ id: 'thread_1' });
                }
                if (requestUrl.includes('/thread_1')) {
                    return jsonResponse({
                        permalink: 'https://threads.net/@gredice/post/thread_1',
                    });
                }
                return jsonResponse({ id: 'thread_container_1' });
            });

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'text',
                title: '',
                body: 'Threads update',
            });

            assert.equal(result.ok, true);
            if (result.ok) assert.equal(result.providerPostId, 'thread_1');
        },
    );
});

test('LinkedIn adapter creates an organic text post', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_LINKEDIN_ENABLED: 'true',
            SOCIAL_PROVIDER_LINKEDIN_ACCESS_TOKEN: 'li-token',
            SOCIAL_PROVIDER_LINKEDIN_DEFAULT_DESTINATION:
                'urn:li:organization:123',
            SOCIAL_PROVIDER_LINKEDIN_ALLOWED_DESTINATIONS:
                'urn:li:organization:123',
        },
        async () => {
            const adapter = new LinkedInProviderAdapter(async () =>
                jsonResponse({}, 201, {
                    'x-restli-id': 'urn:li:share:123',
                }),
            );

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'text',
                title: '',
                body: 'LinkedIn update',
            });

            assert.equal(result.ok, true);
            if (result.ok) {
                assert.equal(result.providerPostId, 'urn:li:share:123');
            }
        },
    );
});

test('WhatsApp adapter sends a Cloud API message directly', async () => {
    await withEnv(
        {
            SOCIAL_PROVIDER_WHATSAPP_ENABLED: 'true',
            SOCIAL_PROVIDER_WHATSAPP_ACCESS_TOKEN: 'wa-token',
            SOCIAL_PROVIDER_WHATSAPP_PHONE_NUMBER_ID: '12345',
            SOCIAL_PROVIDER_WHATSAPP_DEFAULT_DESTINATION: '385911234567',
            SOCIAL_PROVIDER_WHATSAPP_ALLOWED_DESTINATIONS: '385911234567',
        },
        async () => {
            const adapter = new WhatsAppProviderAdapter(async () =>
                jsonResponse({ messages: [{ id: 'wamid.1' }] }),
            );

            const result = await adapter.publishPost({
                providerAccountKey: 'default',
                postType: 'text',
                title: '',
                body: 'WhatsApp update',
            });

            assert.equal(result.ok, true);
            if (result.ok) assert.equal(result.providerPostId, 'wamid.1');
        },
    );
});

test('setup reports missing requirements and does not expose values or server destinations', () => {
    const options = {
        providerAccountKey: 'brand-main',
        env: {
            SOCIAL_PROVIDER_WHATSAPP_ACCESS_TOKEN: 'confidential',
            SOCIAL_PROVIDER_WHATSAPP_BRAND_MAIN_ALLOWED_DESTINATIONS:
                '385911234567,385911234568',
        },
    };
    const check = checkSocialSetup(
        'whatsapp',
        ['385911234567', '385911234569'],
        options,
    );
    assert.deepEqual(check, {
        enabled: false,
        missing: [['PHONE_NUMBER_ID']],
        shared: false,
        destinations: 'blocked',
        privateTikTok: false,
    });
    const withSender = checkSocialSetup('whatsapp', ['385911234567'], {
        ...options,
        env: {
            ...options.env,
            SOCIAL_PROVIDER_WHATSAPP_BRAND_MAIN_ENABLED: 'true',
            SOCIAL_PROVIDER_WHATSAPP_BRAND_MAIN_PHONE_NUMBER_ID:
                'confidential-id',
        },
    });
    assert.deepEqual(withSender, {
        enabled: true,
        missing: [],
        shared: true,
        destinations: 'allowed',
        privateTikTok: false,
    });
});

test('setup accepts alternative credentials and enforces the Reddit server allowlist', () => {
    const env = {
        SOCIAL_PROVIDER_REDDIT_VRT_CLIENT_ID: 'test',
        SOCIAL_PROVIDER_REDDIT_VRT_CLIENT_SECRET: 'test',
        SOCIAL_PROVIDER_REDDIT_VRT_REFRESH_TOKEN: 'test',
        SOCIAL_PROVIDER_REDDIT_VRT_USER_AGENT: 'test',
        SOCIAL_PROVIDER_REDDIT_VRT_ENABLED: 'true',
    };
    const options = { providerAccountKey: 'vrt', env };
    const result = checkSocialSetup('reddit', ['gardening'], options);
    assert.deepEqual(result.missing, []);
    assert.equal(result.shared, false);
    assert.equal(result.destinations, 'blocked');
    assert.equal(
        checkSocialSetup('reddit', ['gardening'], {
            ...options,
            env: {
                ...env,
                SOCIAL_PROVIDER_REDDIT_DEFAULT_DESTINATION: 'gardening',
            },
        }).destinations,
        'allowed',
    );
    const google = checkSocialSetup(
        'google_business',
        ['accounts/123/locations/456'],
        {
            providerAccountKey: 'vrt',
            env: {
                SOCIAL_PROVIDER_GOOGLE_BUSINESS_VRT_CLIENT_ID: 'test',
                SOCIAL_PROVIDER_GOOGLE_BUSINESS_VRT_CLIENT_SECRET: 'test',
                SOCIAL_PROVIDER_GOOGLE_BUSINESS_VRT_REFRESH_TOKEN: 'test',
            },
        },
    );
    assert.deepEqual(google.missing, []);
    assert.equal(google.destinations, 'unrestricted');
});

test('setup reports TikTok self-only default and honors an explicit blank account credential', () => {
    const options = {
        providerAccountKey: 'vrt',
        env: {
            SOCIAL_PROVIDER_TIKTOK_ACCESS_TOKEN: 'shared',
            SOCIAL_PROVIDER_TIKTOK_VRT_ACCESS_TOKEN: '',
        },
    };
    const result = checkSocialSetup('tiktok', ['@vrt'], options);
    assert.equal(result.privateTikTok, true);
    assert.deepEqual(result.missing, [['ACCESS_TOKEN']]);
    assert.equal(
        checkSocialSetup('tiktok', ['@vrt'], {
            ...options,
            env: {
                ...options.env,
                SOCIAL_PROVIDER_TIKTOK_VRT_PRIVACY_LEVEL: 'PUBLIC_TO_EVERYONE',
            },
        }).privateTikTok,
        false,
    );
});

test('slow Instagram Reel returns a resumable upload and only the final media ID is a receipt', async () => {
    await withEnv(directMetaEnv, async () => {
        const { calls, send } = metaRequests(
            { id: '100' },
            { status_code: 'IN_PROGRESS' },
            { status_code: 'FINISHED' },
            { id: '200' },
            {},
        );
        const input: SocialPostInput = {
            providerAccountKey: 'brand',
            destination: '456',
            postType: 'reel',
            title: 'Berba',
            mediaUrls: [clip],
        };
        const first = await new InstagramProviderAdapter(send).publishPost(
            input,
        );
        assert.ok('processing' in first);
        assert.deepEqual(first.processing.containerIds, ['100']);
        assert.equal(first.processing.phase, 'processing');
        assert.equal(first.providerPostId, undefined);
        assert.deepEqual(
            calls.map((c) => c.path),
            ['media', '100'],
        );
        let publishClaims = 0;
        const final = await new InstagramProviderAdapter(send).resume(
            input,
            first.processing,
            async () => {
                publishClaims++;
            },
        );
        assert.ok(final.ok);
        assert.equal(final.providerPostId, '200');
        assert.equal(final.permalink, '');
        assert.equal(publishClaims, 1);
        assert.deepEqual(
            calls.map((c) => c.path),
            ['media', '100', '100', 'media_publish', '200'],
        );
        assert.equal(calls[3].params.get('creation_id'), '100');
    });
});

test('Instagram resumes ordered carousel children and then the parent without recreating either', async () => {
    await withEnv(directMetaEnv, async () => {
        const ready = { status_code: 'FINISHED' };
        const { calls, send } = metaRequests(
            { id: '101' },
            { id: '102' },
            ready,
            {},
            ready,
            ready,
            { id: '103' },
            { status_code: 'IN_PROGRESS' },
            ready,
            { id: '104' },
            { permalink: 'https://instagram.com/p/104' },
        );
        const input: SocialPostInput = {
            providerAccountKey: 'brand',
            destination: '456',
            postType: 'carousel',
            title: 'Berba',
            mediaUrls: [photo, clip],
        };
        const adapter = new InstagramProviderAdapter(send);
        let claims = 0;
        const claim = async () => {
            claims++;
        };
        const children = await adapter.publishPost(input);
        assert.ok('processing' in children);
        assert.deepEqual(children.processing.containerIds, ['101', '102']);
        assert.equal(children.processing.phase, 'unavailable');
        const parent = await adapter.resume(input, children.processing, claim);
        assert.ok('processing' in parent);
        assert.deepEqual(parent.processing.containerIds, ['103']);
        assert.equal(
            parent.processing.startedAt,
            children.processing.startedAt,
        );
        assert.equal(claims, 0);
        const result = await adapter.resume(input, parent.processing, claim);
        assert.ok(result.ok);
        assert.equal(result.providerPostId, '104');
        assert.equal(claims, 1);
        assert.deepEqual(
            calls.map((c) => c.path),
            [
                'media',
                'media',
                '101',
                '102',
                '101',
                '102',
                'media',
                '103',
                '103',
                'media_publish',
                '104',
            ],
        );
        assert.equal(calls[6].params.get('children'), '101,102');
        assert.equal(calls[9].params.get('creation_id'), '103');
    });
});

test('a stale Instagram worker stops before media_publish even after FINISHED', async () => {
    await withEnv(directMetaEnv, async () => {
        const { calls, send } = metaRequests({ status_code: 'FINISHED' });
        const input: SocialPostInput = {
            providerAccountKey: 'brand',
            destination: '456',
            postType: 'story',
            title: '',
            mediaUrls: [clip],
        };
        await assert.rejects(
            new InstagramProviderAdapter(send).resume(
                input,
                {
                    phase: 'processing',
                    containerIds: ['123'],
                    startedAt: Date.now(),
                },
                async () => {
                    throw new Error('stale claim');
                },
            ),
            /stale claim/,
        );
        assert.deepEqual(
            calls.map((c) => c.path),
            ['123'],
        );
    });
});
