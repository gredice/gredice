import assert from 'node:assert/strict';
import test from 'node:test';
import type { SelectSocialPost } from '@gredice/storage';
import { socialPostProgress } from '../socialPublishingProgress';
import { socialProviderEnvVar } from './config';
import { checkSocialPublication } from './confirmation';

const now = new Date();
const channelId = 'a'.repeat(24);
function receipt(
    provider: SelectSocialPost['provider'],
    destination: string,
    id = '123',
): SelectSocialPost {
    const providerAccountKey = 'confirmation-test';
    for (const [field, value] of Object.entries({
        ENABLED: 'true',
        ACCESS_TOKEN: 'fixture-token',
        ALLOWED_DESTINATIONS: destination,
        DEFAULT_DESTINATION: destination,
        BUFFER_API_KEY: 'fixture-token',
        BUFFER_KEY_PROVIDER: '',
    }))
        process.env[socialProviderEnvVar(provider, field, providerAccountKey)] =
            value;
    return {
        id: 1,
        provider,
        destination,
        providerAccountKey,
        status: 'submitted',
        postType: 'image',
        title: null,
        body: null,
        url: null,
        mediaUrls: null,
        providerSubmissionId: id,
        providerPermalink: null,
        providerMetadata: null,
        failureCode: null,
        failureMessage: null,
        failureMetadata: null,
        scheduledAt: null,
        queuedAt: null,
        submittedAt: now,
        publishedAt: null,
        canceledAt: null,
        createdAt: now,
        updatedAt: now,
    };
}

async function lookup(post: SelectSocialPost, payload: unknown, status = 200) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const result = await checkSocialPublication(post, async (url, init) => {
        calls.push({ url: String(url), init });
        return Response.json(payload, { status });
    });
    assert.equal(calls.length, 1);
    const [{ url, init }] = calls;
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal);
    assert.ok(!url.includes('fixture-token'));
    assert.equal(
        new Headers(init.headers).get('authorization'),
        'Bearer fixture-token',
    );
    assert.equal(JSON.stringify(result).includes('secret'), false);
    if (url === 'https://api.buffer.com') {
        const request = JSON.parse(String(init.body));
        assert.match(request.query, /^query PostStatus/);
        assert.doesNotMatch(request.query, /mutation/);
        assert.deepEqual(request.variables, {
            input: { id: post.providerSubmissionId },
        });
    } else if (post.provider === 'tiktok') {
        assert.equal(
            url,
            'https://open.tiktokapis.com/v2/post/publish/status/fetch/',
        );
        assert.deepEqual(JSON.parse(String(init.body)), {
            publish_id: post.providerSubmissionId,
        });
    } else {
        assert.equal(init.method ?? 'GET', 'GET');
        assert.equal(init.body, undefined);
    }
    return result;
}

test('Buffer reads the original automatic post and channel for all three transports, never the current publishing method', async () => {
    for (const provider of ['instagram', 'facebook', 'tiktok'] as const) {
        const post = receipt(
            provider,
            provider === 'tiktok' ? '@test' : `buffer:${channelId}`,
            'post',
        );
        post.providerMetadata = { via: 'buffer', status: 'sending', channelId };
        const read = (status: string, fields = {}) =>
            lookup(post, {
                data: {
                    post: {
                        id: 'post',
                        channelId,
                        status,
                        schedulingType: 'automatic',
                        ...fields,
                    },
                },
            });
        for (const state of ['scheduled', 'sending'])
            assert.equal((await read(state)).status, 'pending');
        const sentAt = '2025-01-01T10:00:00Z';
        const externalLink = 'https://example.com/post';
        assert.deepEqual(await read('sent', { sentAt, externalLink }), {
            status: 'published',
            permalink: externalLink,
            publishedAt: new Date(sentAt),
        });
        for (const fields of [
            { channelId: 'different' },
            { id: 'different' },
            { schedulingType: 'notification' },
            { sentAt },
            { externalLink },
        ])
            assert.equal((await read('error', fields)).status, 'manual');
        const failure = await read('error', { message: 'secret' });
        assert.ok(failure.status === 'failed' && failure.retryable);
        assert.equal(
            (
                await lookup(post, {
                    errors: [{ message: 'secret' }],
                    data: { post: { status: 'error' } },
                })
            ).status,
            'pending',
        );
    }
});

test('direct TikTok distinguishes completion, transient failure, policy decisions and ambiguous responses', async () => {
    const post = receipt('tiktok', '@demo', 'v_pub_url~123');
    const read = (status: string, fail_reason?: string, extra = {}) =>
        lookup(post, {
            error: { code: 'ok' },
            data: { status, fail_reason, ...extra },
        });
    assert.equal((await read('PUBLISH_COMPLETE')).status, 'published');
    assert.equal((await read('PROCESSING_DOWNLOAD')).status, 'pending');
    const failed = await read('FAILED', 'video_pull_failed');
    assert.ok(failed.status === 'failed' && failed.retryable);
    const policy = await read('FAILED', 'spam_risk');
    assert.ok(policy.status === 'failed' && !policy.retryable);
    assert.equal(
        (
            await read('FAILED', 'internal', {
                publicaly_available_post_id: ['123'],
            })
        ).status,
        'manual',
    );
    assert.equal(
        (
            await lookup(post, {
                error: { code: 'invalid' },
                data: { status: 'FAILED' },
            })
        ).status,
        'pending',
    );
});

test('Facebook checks the exact Story, feed publication or video publishing phase, not encoding alone', async () => {
    const post = receipt('facebook', '124');
    post.postType = 'story';
    assert.equal(
        (await lookup(post, { data: [{ post_id: '124' }] })).status,
        'pending',
    );
    assert.equal(
        (
            await lookup(post, {
                data: [
                    { post_id: '123', url: 'https://facebook.com/stories/123' },
                ],
            })
        ).status,
        'published',
    );
    post.postType = 'text';
    assert.equal(
        (await lookup(post, { id: '123', is_published: true })).status,
        'published',
    );
    post.postType = 'reel';
    assert.equal(
        (await lookup(post, { id: '123', status: { video_status: 'ready' } }))
            .status,
        'pending',
    );
    assert.equal(
        (
            await lookup(post, {
                id: '123',
                status: {
                    video_status: 'ready',
                    publishing_phase: { publish_status: 'published' },
                },
            })
        ).status,
        'published',
    );
    const failure = await lookup(post, {
        id: '123',
        status: { video_status: 'error' },
    });
    assert.ok(failure.status === 'failed' && failure.retryable);
});

test('confirmed Facebook Reels keep Meta links or use the verified video ID when no link is supplied', async () => {
    const post = receipt('facebook', '124');
    post.postType = 'reel';
    const status = {
        video_status: 'ready',
        publishing_phase: { publish_status: 'published' },
    };
    for (const [link, expected] of [
        ['/reel/123/', 'https://www.facebook.com/reel/123/'],
        [
            '/example/videos/123/',
            'https://www.facebook.com/example/videos/123/',
        ],
        ['https://facebook.com/reel/123', 'https://facebook.com/reel/123'],
        [
            '/watch/?v=123&access_token=secret#fragment',
            'https://www.facebook.com/watch/?v=123',
        ],
        [
            '/example/videos/123/?tracking=secret',
            'https://www.facebook.com/example/videos/123/',
        ],
        [undefined, 'https://www.facebook.com/reel/123/'],
        ['//example.org/reel/123', 'https://www.facebook.com/reel/123/'],
        [
            'https://facebook.com.example.org/reel/123',
            'https://www.facebook.com/reel/123/',
        ],
        [
            'https://user:pwd@facebook.com/reel/123',
            'https://www.facebook.com/reel/123/',
        ],
        ['/l.php?u=https://example.com', 'https://www.facebook.com/reel/123/'],
    ]) {
        const result = await lookup(post, {
            id: '123',
            status,
            permalink_url: link,
        });
        assert.ok(result.status === 'published');
        assert.equal(result.permalink, expected);
    }
    assert.deepEqual(
        await lookup(post, {
            id: '123',
            status: { video_status: 'processing' },
            permalink_url: '/reel/123/',
        }),
        { status: 'pending' },
    );
    assert.deepEqual(await lookup(post, { id: '999', status }), {
        status: 'pending',
    });
});

test('the progress read can open historical direct Reels without changing their receipt or guessing Buffer links', () => {
    const post = receipt('facebook', '124', '123');
    post.status = 'published';
    post.publishedAt = now;
    post.postType = 'reel';
    post.providerMetadata = { submittedAs: 'reel' };
    assert.equal(
        socialPostProgress(post).providerPermalink,
        'https://www.facebook.com/reel/123/',
    );
    assert.equal(post.providerPermalink, null);
    for (const override of [
        { providerSubmissionId: '123_456' },
        { providerSubmissionId: null },
        { providerMetadata: { via: 'buffer', submittedAs: 'reel' } },
        { providerMetadata: null },
        { provider: 'instagram' },
        { postType: 'story' },
        { postType: 'video' },
        { status: 'submitted' },
        { status: 'failed' },
    ] as const) {
        assert.equal(
            socialPostProgress({ ...post, ...override }).providerPermalink,
            null,
        );
    }
});

test('Instagram and Threads check final media, reject unrelated objects and never expose provider errors', async () => {
    for (const provider of ['instagram', 'threads'] as const) {
        const post = receipt(provider, '1234');
        post.providerMetadata = { mediaContainerId: '555' };
        assert.equal(
            (
                await lookup(post, {
                    id: '555',
                    status: 'FINISHED',
                    permalink: 'https://example.com/',
                })
            ).status,
            'pending',
        );
        assert.equal(
            (
                await lookup(post, {
                    id: '123',
                    timestamp: '2026-01-01T00:00:00Z',
                })
            ).status,
            'published',
        );
        for (const status of [403, 404, 429, 503])
            assert.equal(
                (await lookup(post, { error: { message: 'secret' } }, status))
                    .status,
                'pending',
            );
        assert.equal(
            (
                await checkSocialPublication(post, async () => {
                    throw new Error('secret');
                })
            ).status,
            'pending',
        );
    }
});

test('Google Business and LinkedIn require live states on the intended account', async () => {
    const destination = 'accounts/1/locations/2';
    const name = `${destination}/localPosts/3`;
    const google = receipt('google_business', destination, name);
    assert.equal(
        (
            await lookup(google, {
                name,
                state: 'PROCESSING',
                searchUrl: 'https://example.com/',
            })
        ).status,
        'pending',
    );
    assert.equal(
        (await lookup(google, { name, state: 'LIVE' })).status,
        'published',
    );
    const rejected = await lookup(google, { name, state: 'REJECTED' });
    assert.ok(rejected.status === 'failed' && !rejected.retryable);
    const author = 'urn:li:organization:1234';
    const id = 'urn:li:share:456';
    const linkedIn = receipt('linkedin', author, id);
    assert.equal(
        (await lookup(linkedIn, { id, author, lifecycleState: 'PUBLISHED' }))
            .status,
        'published',
    );
    assert.equal(
        (
            await lookup(linkedIn, {
                id,
                author: 'wrong',
                lifecycleState: 'PUBLISHED',
            })
        ).status,
        'pending',
    );
    assert.equal(
        (await lookup(linkedIn, { id, author, lifecycleState: 'PROCESSING' }))
            .status,
        'pending',
    );
    const failed = await lookup(linkedIn, {
        id,
        author,
        lifecycleState: 'PUBLISH_FAILED',
    });
    assert.ok(failed.status === 'failed' && !failed.retryable);
});

test('unsupported and expired submissions are manual, only verified retryable failures expose an action', () => {
    for (const provider of ['x', 'reddit', 'whatsapp'] as const)
        assert.equal(
            socialPostProgress(receipt(provider, 'demo')).nextCheckAt,
            null,
        );
    const post = receipt('instagram', '123');
    assert.equal(socialPostProgress(post).nextCheckAt, now.getTime() + 60_000);
    assert.equal(
        socialPostProgress({ ...post, submittedAt: new Date(0) }).nextCheckAt,
        null,
    );
    const failed = {
        ...post,
        status: 'failed' as const,
        failureCode: 'publication_failed',
        failureMetadata: { rejectedSubmissionId: '123' },
        failureMessage: 'Provjeri format.',
    };
    assert.equal(socialPostProgress(failed).retryVersion, null);
    const retired = {
        ...failed,
        providerSubmissionId: null,
        submittedAt: null,
    };
    assert.equal(socialPostProgress(retired).retryVersion, now.getTime());
    const blocked = socialPostProgress({
        ...retired,
        failureCode: 'publication_rejected',
    });
    assert.equal(blocked.retryVersion, null);
    assert.equal(blocked.uncertain, false);
    assert.equal(blocked.failureMessage, 'Provjeri format.');
});
