import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type {
    CreateSocialPostInput,
    SelectSocialPost,
    UpdateSocialPostStatusInput,
} from '@gredice/storage';
import {
    instagramProcessing,
    instagramProcessingWindow,
} from '@gredice/storage/instagramProcessing';
import { BufferClient } from '../../src/social/providers/buffer/bufferClient';
import type {
    SocialDeliveryResult,
    SocialPostInput,
} from '../../src/social/providers/types';
import { socialPostProgress } from '../../src/social/socialPublishingProgress';

const workers: (() => Promise<void>)[] = [];
const posts = new Map<number, SelectSocialPost>();
const deliveries: SocialPostInput[] = [];
let allowed = true;
let enabled = true;
let failedWrite = false;
const denied: SocialDeliveryResult = {
    ok: false,
    code: 'auth_failed',
    message: 'Access denied',
    retriable: false,
    details: { reason: 'sensitive' },
};
let storyResult: SocialDeliveryResult;
let instagramLists = 0;
const channel = {
    provider: 'instagram',
    providerAccountKey: 'fixture',
    destination: '12345',
    accountId: 7,
};
process.env.SOCIAL_PROVIDER_INSTAGRAM_FIXTURE_PUBLISH_VIA = 'direct';
process.env.SOCIAL_PROVIDER_INSTAGRAM_FIXTURE_ALLOWED_DESTINATIONS =
    channel.destination;
process.env.SOCIAL_PROVIDER_INSTAGRAM_FIXTURE_DEFAULT_DESTINATION = '';

function get(id: number) {
    const post = posts.get(id);
    assert.ok(post);
    return post;
}

function update(id: number, patch: Partial<SelectSocialPost>) {
    const post = get(id);
    const saved = {
        ...post,
        ...patch,
        updatedAt: new Date(post.updatedAt.getTime() + 1),
    };
    posts.set(id, saved);
    return saved;
}

mock.module('next/server', {
    namedExports: { after: (task: () => Promise<void>) => workers.push(task) },
});
mock.module('next/cache', { namedExports: { revalidatePath() {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: {
        auth: async (roles: string[]) => {
            assert.deepEqual(roles, ['admin']);
            if (!allowed) throw new Error('Forbidden');
        },
        withAuth: async (roles: string[], run: () => Promise<Response>) => {
            assert.deepEqual(roles, ['admin']);
            return allowed ? run() : new Response(null, { status: 401 });
        },
    },
});
mock.module('@gredice/storage', {
    namedExports: {
        withDueWorkCommitSignals: (run: () => Promise<unknown>) => run(),
        changeSocialPostSchedule() {},
        redisCacheKeyForEnvironment() {},
        redisFailFastClient: () => null,
        listSocialAccounts: async () => [
            {
                ...channel,
                id: 7,
                status: enabled ? 'active' : 'disabled',
                allowedDestinations: ['12345'],
            },
        ],
        listSocialPosts: async ({ ids }: { ids: number[] }) => ids.map(get),
        listReadySocialPosts: async () =>
            Array.from(posts.values()).filter(
                (post) => post.status === 'queued',
            ),
        getSocialPostById: async (id: number) => posts.get(id),
        createSocialPost: async (input: CreateSocialPostInput) => {
            if (failedWrite && input.postType === 'story')
                throw new Error('lost write');
            const id = posts.size + 1;
            const now = new Date();
            const post: SelectSocialPost = {
                status: 'created',
                title: null,
                body: null,
                url: null,
                mediaUrls: null,
                providerSubmissionId: null,
                providerPermalink: null,
                providerMetadata: null,
                failureCode: null,
                failureMessage: null,
                failureMetadata: null,
                scheduledAt: null,
                queuedAt: null,
                submittedAt: null,
                publishedAt: null,
                canceledAt: null,
                createdAt: now,
                updatedAt: now,
                id,
                ...input,
            };
            posts.set(id, post);
            return post;
        },
        requeueFailedSocialPost: async ({
            id,
            updatedAt,
        }: {
            id: number;
            updatedAt: Date;
        }) => {
            const post = get(id);
            if (
                post.status !== 'failed' ||
                post.updatedAt.getTime() !== updatedAt.getTime()
            )
                return null;
            return update(id, {
                status: 'queued',
                failureCode: null,
                failureMessage: null,
                failureMetadata: null,
            });
        },
        listDueInstagramPosts: async () => {
            instagramLists++;
            return Array.from(posts.values()).filter((post) =>
                instagramProcessing(post),
            );
        },
        claimInstagramProcessing: async (post: SelectSocialPost) =>
            post.updatedAt === get(post.id).updatedAt
                ? update(post.id, {})
                : null,
        claimSocialPost: async ({ id }: { id: number }) =>
            get(id).status === 'queued'
                ? update(id, { status: 'submitting' })
                : null,
        updateSocialPostStatus: async ({
            id,
            expectedStatus,
            expectedUpdatedAt,
            ...patch
        }: UpdateSocialPostStatusInput) => {
            if (
                get(id).status !== expectedStatus ||
                get(id).updatedAt !== expectedUpdatedAt
            )
                return null;
            return update(id, patch);
        },
    },
});

const providers = await import('../../src/social/providers/index.ts');
mock.module('../../src/social/providers/index.ts', {
    namedExports: {
        ...providers,
        createSocialProviderAdapter: () => ({
            validateConfig: () => null,
            publishPost: async (input: SocialPostInput) => {
                deliveries.push(input);
                if (input.postType === 'story') return storyResult;
                return {
                    ok: true,
                    providerPostId: 'feed',
                    permalink: 'https://example.com/feed',
                };
            },
        }),
    },
});
const {
    publishSocialPostAction,
    processSocialPublishingQueueAction,
    retrySocialPostAction,
} = await import('./socialPublishActions.ts');
const { POST: processInstagram } = await import(
    '../api/social-publishing/instagram-processing/route.ts'
);
const { GET } = await import('../api/social-publishing/progress/route.ts');

function batch() {
    const form = new FormData();
    form.set('submissionToken', crypto.randomUUID());
    form.set('intent', 'publish');
    form.set('body', 'Private draft');
    form.set(
        'targets',
        JSON.stringify([
            {
                ...channel,
                id: 'feed',
                postType: 'image',
                mediaUrls: 'https://example.com/feed.jpg',
            },
            {
                ...channel,
                id: 'story',
                postType: 'story',
                mediaUrls: 'https://example.com/story.mp4',
            },
        ]),
    );
    return form;
}

test.beforeEach(() => {
    instagramLists = 0;
    process.env.SOCIAL_PUBLISHING_QUEUE_SECRET = 'test-secret';
    process.env.SOCIAL_PROVIDER_INSTAGRAM_FIXTURE_ENABLED = 'true';
    process.env.SOCIAL_PROVIDER_INSTAGRAM_FIXTURE_ACCESS_TOKEN =
        'fixture-token';
    storyResult = denied;
    allowed = true;
    enabled = true;
    failedWrite = false;
    workers.length = 0;
    posts.clear();
    deliveries.length = 0;
});

test('accepts before delivery, races queue processing, retries only a rejected placement and never replays a stale attempt', async () => {
    const form = batch();
    const accepted = await publishSocialPostAction(null, form);
    assert.ok(accepted.ok);
    assert.match(accepted.message, /Prihvaćeno za slanje/);
    assert.deepEqual(
        accepted.progress?.map((post) => post.status),
        ['queued', 'queued'],
    );
    assert.equal(
        (await publishSocialPostAction(null, form)).errorCode,
        'duplicate_submission',
    );
    assert.equal(workers.length, 1);
    const queue = await processSocialPublishingQueueAction(
        null,
        new FormData(),
    );
    assert.equal(queue.progress?.length, 2);
    assert.equal(deliveries.length, 0);
    await Promise.all(workers.splice(0).map((worker) => worker()));
    assert.deepEqual(
        deliveries.map((input) => input.postType),
        ['image', 'story'],
    );
    assert.equal(get(1).status, 'published');
    assert.equal(get(2).status, 'failed');

    const response = await GET(
        new Request('https://example.com/progress?id=2'),
    );
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    const data = await response.text();
    assert.doesNotMatch(
        data,
        /sensitive|Private draft|mediaUrls|Metadata|SubmissionId|story.mp4/,
    );
    assert.deepEqual(JSON.parse(data), [socialPostProgress(get(2))]);
    const input = { id: 2, version: get(2).updatedAt.getTime() };
    enabled = false;
    assert.equal((await retrySocialPostAction(input)).ok, false);
    enabled = true;
    const results = await Promise.all([
        retrySocialPostAction(input),
        retrySocialPostAction(input),
    ]);
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal(deliveries.length, 2);
    assert.equal(workers.length, 1);
    await workers[0]();
    assert.deepEqual(deliveries[2], deliveries[1]);
    assert.equal((await retrySocialPostAction(input)).ok, false);
    storyResult = { ok: true, providerPostId: 'accepted', permalink: '' };
    assert.ok(
        (
            await retrySocialPostAction({
                ...input,
                version: get(2).updatedAt.getTime(),
            })
        ).ok,
    );
    await workers[1]();
    assert.equal(get(2).status, 'submitted');
    assert.equal(socialPostProgress(get(2)).retryVersion, null);
    assert.deepEqual(
        deliveries.map((input) => input.postType),
        ['image', 'story', 'story', 'story'],
    );
    assert.equal(posts.size, 2);
});

test('no retry for unconfirmed outcomes, stale requests, delivery evidence or unauthorized callers', async () => {
    const form = batch();
    form.set('intent', 'queue');
    assert.ok((await publishSocialPostAction(null, form)).ok);
    for (const patch of [
        { failureCode: 'provider_unavailable' },
        { failureCode: 'unexpected_publish_error' },
        { failureCode: 'unknown_error' },
        { failureCode: null },
        { failureCode: 'unexpected' },
        { failureCode: 'invalid_request', failureMetadata: { status: 408 } },
        {
            failureCode: 'invalid_request',
            failureMessage:
                'Buffer je odbio zahtjev. Provjeri dozvole i podatke objave.',
        },
        {
            failureCode: 'invalid_request',
            failureMessage: 'Reddit rejected the post payload.',
        },
        {
            failureCode: 'invalid_request',
            failureMessage: 'Buffer nije potvrdio automatsku objavu.',
        },
        { failureCode: 'auth_failed', providerSubmissionId: 'sent' },
    ]) {
        const post = update(2, {
            status: 'failed',
            failureMetadata: null,
            ...patch,
        });
        assert.equal(socialPostProgress(post).retryVersion, null);
        assert.equal(
            (
                await retrySocialPostAction({
                    id: 2,
                    version: post.updatedAt.getTime(),
                })
            ).ok,
            false,
        );
    }
    const progress = (query: string) =>
        GET(new Request(`https://example.com/progress?${query}`));
    assert.equal((await progress('')).status, 400);
    assert.equal((await progress('id=1&id=NaN')).status, 400);
    assert.equal((await progress('id=1&'.repeat(61))).status, 400);
    allowed = false;
    assert.equal((await progress('id=1')).status, 401);
    const eligible = update(2, {
        status: 'failed',
        failureCode: 'auth_failed',
        providerSubmissionId: null,
    });
    assert.equal(
        (
            await retrySocialPostAction({
                id: 2,
                version: eligible.updatedAt.getTime(),
            })
        ).ok,
        false,
    );
    assert.equal(workers.length, 0);
    assert.equal(deliveries.length, 0);
});

test('on a partial write only accepted rows run and the uncertain placement cannot replay', async () => {
    const form = batch();
    failedWrite = true;
    const result = await publishSocialPostAction(null, form);
    assert.equal(result.ok, false);
    assert.equal(result.results?.[1].uncertain, true);
    assert.deepEqual(
        result.progress?.map((post) => post.id),
        [1],
    );
    assert.equal(
        (await publishSocialPostAction(null, form)).errorCode,
        'duplicate_submission',
    );
    await workers[0]();
    assert.deepEqual(
        deliveries.map((input) => input.postType),
        ['image'],
    );
});

test('Buffer createPost timeouts and conflicts survive storage and cannot be replayed', async () => {
    for (const status of [408, 409, 400]) {
        const client = new BufferClient('fixture', async () =>
            Response.json({ message: 'private response' }, { status }),
        );
        storyResult = await client.share('channel', [], 'Story');
        await publishSocialPostAction(null, batch());
        const worker = workers.shift();
        assert.ok(worker);
        await worker();
        const story = get(posts.size);
        assert.equal(story.status, 'failed');
        assert.deepEqual(story.failureMetadata, { status });
        const progress = socialPostProgress(story);
        assert.doesNotMatch(JSON.stringify(progress), /private response/);
        if (status === 400) {
            assert.equal(progress.retryVersion, story.updatedAt.getTime());
            continue;
        }
        assert.equal(progress.retryVersion, null);
        const retry = await retrySocialPostAction({
            id: story.id,
            version: story.updatedAt.getTime(),
        });
        assert.equal(retry.ok, false);
        assert.equal(workers.length, 0);
    }
});

test('a confirmed Buffer send needs no lookup and keeps the selected account even without a permalink', async () => {
    storyResult = {
        ok: true,
        providerPostId: 'receipt',
        permalink: '',
        metadata: { via: 'buffer', status: 'sent', channelId: 'ch' },
    };
    await publishSocialPostAction(null, batch());
    await workers[0]();
    const story = get(2);
    assert.equal(story.status, 'published');
    assert.equal(story.providerPermalink, null);
    assert.deepEqual(story.providerMetadata, {
        accountId: 7,
        via: 'buffer',
        status: 'sent',
        channelId: 'ch',
    });
    assert.equal(socialPostProgress(story).nextCheckAt, null);
});

function tick(secret = 'test-secret') {
    return processInstagram(
        new Request('https://example.com/instagram-processing', {
            method: 'POST',
            headers: { authorization: `Bearer ${secret}` },
        }),
    );
}

async function startInstagram(
    phase: 'processing' | 'publishing' = 'processing',
    age = 0,
) {
    storyResult = {
        ok: true,
        processing: {
            containerIds: ['456789'],
            phase,
            startedAt: Date.now() - age,
        },
    };
    await publishSocialPostAction(null, batch());
    const worker = workers.shift();
    assert.ok(worker);
    await worker();
    return get(posts.size);
}

test('direct Instagram Story survives failed status reads, races two workers and publishes the original container once', async (t) => {
    const post = await startInstagram();
    assert.equal(post.status, 'submitting');
    assert.equal(post.submittedAt, null);
    assert.equal(post.providerSubmissionId, null);
    const progress = socialPostProgress(post);
    assert.equal(progress.mediaProcessing, 'processing');
    assert.equal(progress.retryVersion, null);
    assert.ok(progress.nextCheckAt);
    assert.doesNotMatch(JSON.stringify(progress), /456789|fixture-token/);
    assert.equal((await tick('wrong')).status, 401);
    assert.equal(instagramLists, 0);
    const calls: string[] = [];
    let marker = '';
    let creationId = '';
    const replies = [
        Response.json({}, { status: 503 }),
        Response.json({ status_code: 'IN_PROGRESS' }),
        Response.json({ status_code: 'FINISHED' }),
        Response.json({ id: '987' }),
        Response.json({
            permalink: 'https://instagram.com/stories/fixture/987',
        }),
    ];
    t.mock.method(
        globalThis,
        'fetch',
        async (url: string, init: RequestInit) => {
            calls.push(new URL(url).pathname.split('/').at(-1) ?? '');
            if (init.method === 'POST') {
                marker = instagramProcessing(get(post.id))?.phase ?? '';
                creationId =
                    new URLSearchParams(String(init.body)).get('creation_id') ??
                    '';
            }
            return replies.shift();
        },
    );
    await tick();
    assert.equal(
        socialPostProgress(get(post.id)).mediaProcessing,
        'unavailable',
    );
    await tick();
    assert.equal(
        socialPostProgress(get(post.id)).mediaProcessing,
        'processing',
    );
    await Promise.all([tick(), tick()]);
    await tick();
    assert.deepEqual(calls, [
        '456789',
        '456789',
        '456789',
        'media_publish',
        '987',
    ]);
    assert.equal(marker, 'publishing');
    assert.equal(creationId, '456789');
    const sent = get(post.id);
    assert.equal(sent.status, 'published');
    assert.equal(sent.providerSubmissionId, '987');
    assert.ok(
        sent.providerMetadata &&
            typeof sent.providerMetadata === 'object' &&
            'accountId' in sent.providerMetadata,
    );
    assert.equal(sent.providerMetadata.accountId, 7);
    assert.equal(socialPostProgress(sent).nextCheckAt, null);
    assert.equal(deliveries.length, 2);
});

test('a lost publish response or abandoned publish claim never causes another send', async (t) => {
    const calls: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (url: string, init: RequestInit) => {
            calls.push(new URL(url).pathname.split('/').at(-1) ?? '');
            if (init.method === 'POST') throw new Error('lost response');
            return Response.json({ status_code: 'FINISHED' });
        },
    );
    for (const phase of ['processing', 'publishing'] as const) {
        const { id } = await startInstagram(phase);
        await tick();
        await tick();
        const progress = socialPostProgress(get(id));
        assert.equal(progress.status, 'failed');
        assert.equal(progress.uncertain, true);
        assert.equal(progress.retryVersion, null);
    }
    assert.deepEqual(calls, ['456789', 'media_publish', '456789']);
});

test('expired checks, revoked accounts, and processing failures leave a retryable unsent post', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () =>
        Response.json({ status_code: 'ERROR' }),
    );
    for (const reason of ['timeout', 'disabled', 'error']) {
        const { id } = await startInstagram(
            'processing',
            reason === 'timeout' ? instagramProcessingWindow : 0,
        );
        enabled = reason !== 'disabled';
        await tick();
        enabled = true;
        const progress = socialPostProgress(get(id));
        assert.equal(progress.status, 'failed');
        assert.equal(progress.uncertain, false);
        assert.equal(progress.nextCheckAt, null);
        assert.ok(progress.retryVersion);
        assert.match(progress.failureMessage ?? '', /Objava nije poslana/);
    }
    assert.equal(fetch.mock.callCount(), 1);
});

test('Instagram PUBLISHED resolves a crashed publish without inventing a media receipt or sending again', async (t) => {
    const { id } = await startInstagram('publishing');
    const requests: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (_url: string, init: RequestInit) => {
            requests.push(init.method ?? '');
            return Response.json({ status_code: 'PUBLISHED', id: '456789' });
        },
    );
    await tick();
    await tick();
    assert.deepEqual(requests, ['GET']);
    assert.equal(get(id).status, 'published');
    assert.equal(get(id).providerSubmissionId, null);
    assert.equal(socialPostProgress(get(id)).nextCheckAt, null);
});
