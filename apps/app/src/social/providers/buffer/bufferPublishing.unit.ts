import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { checkSocialSetup } from '../config.ts';
import type { FetchLike } from '../http.ts';
import { FacebookProviderAdapter } from '../meta/facebookAdapter.ts';
import { InstagramProviderAdapter } from '../meta/instagramAdapter.ts';
import { TikTokProviderAdapter } from '../tiktok/tiktokAdapter.ts';
import type { SocialPostInput } from '../types.ts';
import { bufferMedia, checkBufferChannels } from './bufferPublishing.ts';

const channel = {
    id: 'chan',
    organizationId: 'org',
    name: 'Gredice',
    service: 'tiktok',
    isLocked: false,
    isDisconnected: false,
    isQueuePaused: false,
};
const config = {
    SOCIAL_PROVIDER_TIKTOK_VRT_ENABLED: 'true',
    SOCIAL_PROVIDER_TIKTOK_VRT_PUBLISH_VIA: 'buffer',
    SOCIAL_PROVIDER_TIKTOK_VRT_ALLOWED_DESTINATIONS: '@gredice',
    SOCIAL_PROVIDER_TIKTOK_VRT_BUFFER_API_KEY: 'buffer-secret',
    SOCIAL_PROVIDER_TIKTOK_ACCESS_TOKEN: 'direct-secret',
};
const video: SocialPostInput = {
    providerAccountKey: 'vrt',
    destination: '@gredice',
    postType: 'video',
    title: 'Vrt',
    body: 'Berba',
    mediaUrls: [{ url: 'https://example.com/film.MP4?v=1', type: 'video' }],
};
const organization = { data: { account: { organizations: [{ id: 'org' }] } } };
const connected = {
    data: {
        channels: [
            { ...channel, id: 'different', service: 'instagram' },
            channel,
        ],
    },
};
const accepted = {
    data: {
        createPost: {
            __typename: 'PostActionSuccess',
            post: { id: 'post', status: 'sending' },
        },
    },
};
const ready = { id: 'video', type: 'video', status: 'ready' };
const api = 'https://api.buffer.com';
const upload = 'https://uploads.buffer.com/uploads/url';

function mockBuffer(...responses: unknown[]) {
    const calls: {
        url: string;
        token: string | null;
        body: Record<string, unknown>;
    }[] = [];
    const send: FetchLike = async (url, init) => {
        calls.push({
            url: String(url),
            token: new Headers(init?.headers).get('authorization'),
            body: JSON.parse(String(init?.body)),
        });
        const response = responses.shift();
        if (response instanceof Error) throw response;
        return response instanceof Response
            ? response
            : Response.json(response);
    };
    return { calls, send, adapter: new TikTokProviderAdapter(send) };
}

const previous = process.env;
test.beforeEach(() => {
    process.env = { ...previous, ...config };
});
test.afterEach(() => {
    process.env = previous;
});

test('read-only check matches the exact TikTok handle without returning credentials, ids or other channels', async () => {
    const check = checkSocialSetup('tiktok', ['@gredice'], {
        providerAccountKey: 'vrt',
    });
    assert.deepEqual(check, {
        enabled: true,
        destinations: 'allowed',
        privateTikTok: false,
        missing: [],
        shared: false,
    });
    const { calls, send } = mockBuffer(organization, connected);
    const result = await checkBufferChannels(
        'tiktok',
        'vrt',
        ['@gredice'],
        send,
    );
    assert.deepEqual(result, {
        ok: true,
        message: 'TikTok kanal povezan je s Bufferom.',
    });
    assert.equal(calls.length, 2);
    assert.ok(
        calls.every(
            (call) =>
                call.url === api &&
                String(call.body.query).startsWith('query '),
        ),
    );
});

test('shares the video once through Buffer when due and keeps pending delivery separate from publication', async () => {
    const { calls, adapter } = mockBuffer(
        organization,
        connected,
        ready,
        accepted,
    );
    const result = await adapter.publishPost(video);
    assert.deepEqual(result, {
        ok: true,
        providerPostId: 'post',
        permalink: '',
        metadata: { via: 'buffer', status: 'sending', channelId: 'chan' },
    });
    assert.deepEqual(
        calls.map((c) => c.url),
        [api, api, upload, api],
    );
    assert.ok(calls.every((c) => c.token === 'Bearer buffer-secret'));
    assert.deepEqual(calls[1].body.variables, {
        input: { organizationId: 'org' },
    });
    assert.deepEqual(calls[2].body, {
        url: video.mediaUrls?.[0].url,
        metadata: { organizationId: 'org', name: 'gredice.mp4' },
    });
    assert.deepEqual(calls[3].body.variables, {
        input: {
            channelId: 'chan',
            assets: [{ video: { id: 'video' } }],
            text: 'Berba',
            mode: 'shareNow',
            schedulingType: 'automatic',
            needsApproval: false,
        },
    });
});

test('polls a processing upload by id and only shares after it is ready', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { calls, adapter } = mockBuffer(
        organization,
        connected,
        Response.json({ id: 'video', status: 'processing' }, { status: 202 }),
        { data: { assets: { edges: [{ node: ready }] } } },
        accepted,
    );
    const result = adapter.publishPost(video);
    await setImmediate();
    assert.equal(calls.length, 3);
    t.mock.timers.tick(5000);
    assert.equal((await result).ok, true);
    assert.deepEqual(calls[3].body.variables, {
        input: { ids: ['video'], organizationId: 'org' },
    });
    assert.equal(calls.length, 5);
});

test('preserves photo order and title and rejects mixed or excess media before any upload', async () => {
    const photos = ['a.jpg', 'b.webp'].map((url) => ({
        url: `https://example.com/${url}`,
        type: 'image' as const,
    }));
    const { calls, adapter } = mockBuffer(
        organization,
        connected,
        { ...ready, id: 'a', type: 'image' },
        { ...ready, id: 'b', type: 'image' },
        accepted,
    );
    assert.equal(
        (
            await adapter.publishPost({
                ...video,
                postType: 'carousel',
                mediaUrls: photos,
            })
        ).ok,
        true,
    );
    assert.deepEqual(calls[4].body.variables, {
        input: {
            channelId: 'chan',
            assets: [{ image: { id: 'a' } }, { image: { id: 'b' } }],
            text: 'Berba',
            mode: 'shareNow',
            schedulingType: 'automatic',
            needsApproval: false,
            metadata: { tiktok: { title: 'Vrt' } },
        },
    });
    for (const input of [
        {
            ...video,
            postType: 'carousel' as const,
            mediaUrls: photos.concat(photos, photos, photos, photos, photos),
        },
        { ...video, mediaUrls: [...photos, ...(video.mediaUrls ?? [])] },
        {
            ...video,
            postType: 'carousel' as const,
            mediaUrls: [...photos, ...(video.mediaUrls ?? [])],
        },
        { ...video, body: 'x'.repeat(2201) },
        {
            ...video,
            mediaUrls: [
                { type: 'video' as const, url: 'http://example.com/a.mp4' },
            ],
        },
    ])
        assert.equal((await adapter.publishPost(input)).ok, false);
    assert.equal(calls.length, 5);
});

test('requires a single connected, unlocked, active TikTok channel across all organizations', async () => {
    for (const channels of [
        [{ ...channel, service: 'instagram' }],
        [{ ...channel, name: 'gredice2' }],
        [{ ...channel, isQueuePaused: true }],
        [{ ...channel, isLocked: true }],
        [{ ...channel, isDisconnected: true }],
    ]) {
        const { adapter, calls } = mockBuffer(organization, {
            data: { channels },
        });
        const result = await adapter.publishPost(video);
        assert.equal(!result.ok && result.code, 'invalid_destination');
        assert.equal(calls.length, 2);
    }
    const { adapter, calls } = mockBuffer(
        {
            data: {
                account: { organizations: [{ id: 'org' }, { id: 'other' }] },
            },
        },
        connected,
        {
            data: {
                channels: [
                    { ...channel, id: 'other', organizationId: 'other' },
                ],
            },
        },
    );
    assert.equal((await adapter.publishPost(video)).ok, false);
    assert.equal(calls.length, 3);
});

test('disabled, missing, ambiguous or unauthorized settings never fall back to a direct access token', async () => {
    for (const overrides of [
        { ENABLED: 'false' },
        { PUBLISH_VIA: 'typo' },
        { PUBLISH_VIA: '' },
        { BUFFER_API_KEY: '' },
        { ALLOWED_DESTINATIONS: '@wrong' },
        { ALLOWED_DESTINATIONS: '', DEFAULT_DESTINATION: '' },
    ]) {
        Object.assign(process.env, config);
        for (const [field, value] of Object.entries(overrides))
            process.env[`SOCIAL_PROVIDER_TIKTOK_VRT_${field}`] = value;
        const { calls, adapter } = mockBuffer();
        assert.equal((await adapter.publishPost(video)).ok, false);
        assert.equal(calls.length, 0);
    }
});

test('rejects GraphQL, upload and mutation failures without leaking responses or retrying uncertain posts', async () => {
    for (const [responses, code] of [
        [[Response.json({ error: 'secret' }, { status: 403 })], 'auth_failed'],
        [
            [
                {
                    data: organization.data,
                    errors: [
                        {
                            extensions: { code: 'RATE_LIMIT_EXCEEDED' },
                            message: 'secret',
                        },
                    ],
                },
            ],
            'rate_limited',
        ],
        [
            [organization, connected, { ...ready, status: 'failed' }],
            'invalid_request',
        ],
        [
            [organization, connected, { ...ready, type: 'image' }],
            'invalid_request',
        ],
        [
            [
                organization,
                connected,
                ready,
                {
                    data: {
                        createPost: {
                            __typename: 'MutationError',
                            message: 'secret',
                        },
                    },
                },
            ],
            'invalid_request',
        ],
        [
            [
                organization,
                connected,
                ready,
                {
                    data: {
                        createPost: {
                            __typename: 'PostActionSuccess',
                            post: { id: 'post', status: 'error' },
                        },
                    },
                },
            ],
            'invalid_request',
        ],
        [
            [
                organization,
                connected,
                ready,
                { ...accepted, errors: [{ message: 'secret' }] },
            ],
            'provider_unavailable',
        ],
        [
            [organization, connected, ready, new Error('secret')],
            'provider_unavailable',
        ],
    ] as const) {
        const { adapter, calls } = mockBuffer(...responses);
        const result = await adapter.publishPost(video);
        assert.equal(!result.ok && result.code, code);
        assert.doesNotMatch(JSON.stringify(result), /secret/);
        assert.equal(calls.length, responses.length);
        if (code === 'provider_unavailable')
            assert.equal(!result.ok && result.retriable, false);
    }
});

const metaId = '1234567890abcdef12345678';
const metaTarget = `buffer:${metaId}`;
function configureMeta(provider: 'instagram' | 'facebook') {
    const prefix = `SOCIAL_PROVIDER_${provider.toUpperCase()}_VRT_`;
    Object.assign(process.env, {
        [`${prefix}PUBLISH_VIA`]: 'buffer',
        [`${prefix}ENABLED`]: 'true',
        [`${prefix}ALLOWED_DESTINATIONS`]: metaTarget,
        [`${prefix}BUFFER_KEY_PROVIDER`]: 'tiktok',
        [`${prefix}ACCESS_TOKEN`]: 'unused',
    });
    return prefix;
}

for (const provider of ['instagram', 'facebook'] as const) {
    const account = {
        ...channel,
        id: metaId,
        service: provider,
        type: provider === 'instagram' ? 'business' : 'page',
    };
    const Adapter =
        provider === 'instagram'
            ? InstagramProviderAdapter
            : FacebookProviderAdapter;
    const input = { ...video, destination: metaTarget };
    test(`${provider} shares only an explicitly linked Buffer key and checks the exact channel without sending`, async () => {
        const prefix = configureMeta(provider);
        const info = checkSocialSetup(provider, [metaTarget], {
            providerAccountKey: 'vrt',
        });
        assert.deepEqual(info, {
            enabled: true,
            shared: true,
            destinations: 'allowed',
            privateTikTok: false,
            missing: [],
        });
        const { send, calls } = mockBuffer(organization, {
            data: { channels: [channel, account] },
        });
        const result = await checkBufferChannels(
            provider,
            'vrt',
            [metaTarget],
            send,
        );
        assert.equal(result.ok, true);
        assert.equal(calls.length, 2);
        assert.ok(
            calls.every(
                (call) =>
                    call.token === 'Bearer buffer-secret' &&
                    String(call.body.query).startsWith('query '),
            ),
        );
        assert.ok(!JSON.stringify(result).includes(metaId));
        assert.deepEqual(
            checkSocialSetup(provider, ['12345'], { providerAccountKey: 'vrt' })
                .missing,
            [['PUBLISH_VIA=direct']],
        );
        delete process.env[`${prefix}BUFFER_KEY_PROVIDER`];
        assert.deepEqual(
            checkSocialSetup(provider, [metaTarget], {
                providerAccountKey: 'vrt',
            }).missing,
            [['BUFFER_API_KEY']],
        );
        process.env.SOCIAL_PROVIDER_TIKTOK_BUFFER_API_KEY = 'other';
        process.env[
            `SOCIAL_PROVIDER_${provider.toUpperCase()}_OTHER_BUFFER_KEY_PROVIDER`
        ] = 'tiktok';
        process.env[
            `SOCIAL_PROVIDER_${provider.toUpperCase()}_OTHER_PUBLISH_VIA`
        ] = 'buffer';
        assert.deepEqual(
            checkSocialSetup(provider, [metaTarget], {
                providerAccountKey: 'other',
            }).missing,
            [['BUFFER_API_KEY']],
        );
    });
    test(`${provider} does not upload to unrelated, ambiguous or reminder-only channels`, async () => {
        configureMeta(provider);
        for (const channels of [
            [{ ...account, id: 'wrong' }],
            [{ ...account, service: 'tiktok' }],
            [account, account],
            [
                {
                    ...account,
                    type: provider === 'instagram' ? 'profile' : 'group',
                },
            ],
            [{ ...account, isDisconnected: true }],
            [{ ...account, isLocked: true }],
            [{ ...account, isQueuePaused: true }],
        ]) {
            const { send, calls } = mockBuffer(organization, {
                data: { channels },
            });
            const result = await new Adapter(send).publishPost(input);
            assert.equal(!result.ok && result.code, 'invalid_destination');
            assert.equal(calls.length, 2);
        }
    });
    test(`${provider} never falls back to Graph or uses another account when Buffer settings disagree`, async () => {
        for (const [field, value] of [
            ['ENABLED', 'false'],
            ['ALLOWED_DESTINATIONS', ''],
            ['ALLOWED_DESTINATIONS', '12345'],
            ['BUFFER_KEY_PROVIDER', 'other'],
            ['PUBLISH_VIA', ''],
            ['PUBLISH_VIA', 'direct'],
        ]) {
            const prefix = configureMeta(provider);
            process.env[prefix + field] = value;
            const { send, calls } = mockBuffer();
            assert.equal(
                (await new Adapter(send).publishPost(input)).ok,
                false,
            );
            assert.equal(calls.length, 0);
        }
    });
    test(`${provider} shares a single story asset without feed text or feed distribution`, async () => {
        configureMeta(provider);
        const story = { ...input, postType: 'story' as const };
        const { send, calls } = mockBuffer(
            organization,
            { data: { channels: [account] } },
            ready,
            accepted,
        );
        const adapter = new Adapter(send);
        const file = {
            type: 'image',
            url: 'https://example.com/photo.jpg',
        } as const;
        for (const mediaUrls of [[], [file, file]]) {
            assert.equal(
                (await adapter.publishPost({ ...story, mediaUrls })).ok,
                false,
            );
        }
        assert.equal(calls.length, 0);
        assert.ok((await adapter.publishPost(story)).ok);
        assert.deepEqual(calls[3].body.variables, {
            input: {
                channelId: metaId,
                mode: 'shareNow',
                schedulingType: 'automatic',
                needsApproval: false,
                assets: [{ video: { id: 'video' } }],
                text: '',
                metadata:
                    provider === 'instagram'
                        ? {
                              instagram: {
                                  type: 'story',
                                  shouldShareToFeed: false,
                              },
                          }
                        : { facebook: { type: 'story' } },
            },
        });
    });
    test(`${provider} sends a reel with the right metadata only once`, async () => {
        configureMeta(provider);
        const { send, calls } = mockBuffer(
            organization,
            { data: { channels: [account] } },
            ready,
            accepted,
        );
        const result = await new Adapter(send).publishPost({
            ...input,
            postType: 'reel',
        });
        assert.ok(result.ok);
        assert.equal(result.metadata?.via, 'buffer');
        assert.equal(calls.length, 4);
        assert.deepEqual(calls[3].body.variables, {
            input: {
                channelId: metaId,
                mode: 'shareNow',
                schedulingType: 'automatic',
                needsApproval: false,
                assets: [{ video: { id: 'video' } }],
                text: 'Berba',
                metadata:
                    provider === 'instagram'
                        ? {
                              instagram: {
                                  type: 'reel',
                                  shouldShareToFeed: true,
                              },
                          }
                        : { facebook: { type: 'reel' } },
            },
        });
    });
}

test('Facebook links use a link card without uploading assets', async () => {
    configureMeta('facebook');
    const { calls, send } = mockBuffer(
        organization,
        {
            data: {
                channels: [
                    {
                        ...channel,
                        id: metaId,
                        service: 'facebook',
                        type: 'page',
                    },
                ],
            },
        },
        accepted,
    );
    const link = {
        ...video,
        postType: 'link' as const,
        destination: metaTarget,
        url: 'https://example.com/garden',
    };
    assert.equal(bufferMedia('facebook', link).ok, false);
    const result = await new FacebookProviderAdapter(send).publishPost({
        ...link,
        mediaUrls: [],
    });
    assert.ok(result.ok);
    assert.deepEqual(calls[2].body.variables, {
        input: {
            channelId: metaId,
            mode: 'shareNow',
            schedulingType: 'automatic',
            needsApproval: false,
            assets: [],
            text: 'Berba',
            metadata: {
                facebook: { type: 'post', linkAttachment: { url: link.url } },
            },
        },
    });
});

test('Instagram preserves mixed carousel order, sends standalone videos as reels and limits stories to one asset', () => {
    const mediaUrls = [
        { type: 'image' as const, url: 'https://example.com/image.jpg' },
        ...(video.mediaUrls ?? []),
    ];
    const carousel = { ...video, mediaUrls, postType: 'carousel' as const };
    const mixed = bufferMedia('instagram', carousel);
    assert.ok(mixed.ok);
    assert.deepEqual(
        mixed.files.map((f) => f.type),
        ['image', 'video'],
    );
    assert.deepEqual(mixed.metadata, {
        instagram: { type: 'post', shouldShareToFeed: true },
    });
    const single = bufferMedia('instagram', video);
    assert.ok(single.ok);
    assert.deepEqual(single.metadata, {
        instagram: { type: 'reel', shouldShareToFeed: true },
    });
    assert.equal(bufferMedia('facebook', carousel).ok, false);
    assert.equal(
        bufferMedia('instagram', { ...carousel, postType: 'story' }).ok,
        false,
    );
    const story = bufferMedia('instagram', { ...video, postType: 'story' });
    assert.ok(story.ok);
    assert.deepEqual(story.metadata, {
        instagram: { type: 'story', shouldShareToFeed: false },
    });
});
