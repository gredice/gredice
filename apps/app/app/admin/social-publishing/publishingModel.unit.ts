import assert from 'node:assert/strict';
import test from 'node:test';
import type { SelectSocialPost } from '@gredice/storage';
import {
    calendarEntries,
    filterPlans,
    plannerPosts,
    plannerStatus,
} from '../social-planner/socialPlannerModel';
import {
    copiedMedia,
    initialChannels,
    manualChannel,
    resolveChannel,
} from './composerModel';
import {
    type PublishingAccount,
    publishingAccount,
    publishingCounts,
    publishingFeed,
    publishingHref,
} from './publishingModel';

const start = new Date('2026-03-20T08:00:00Z');
const later = new Date('2026-03-21T08:00:00Z');
const account = publishingAccount({
    id: 1,
    provider: 'tiktok',
    providerAccountKey: 'gredice',
    label: 'Gredice',
    handle: '@gredice',
    status: 'active',
    defaultDestination: '@gredice',
    allowedDestinations: null,
    externalAccountId: null,
    credentialReference: 'private',
    providerMetadata: null,
    createdAt: start,
    updatedAt: start,
});
const queued: SelectSocialPost = {
    id: 1,
    provider: account.provider,
    providerAccountKey: account.providerAccountKey,
    destination: '@gredice',
    postType: 'video',
    status: 'queued',
    title: null,
    body: 'Berba',
    url: null,
    mediaUrls: null,
    providerSubmissionId: null,
    providerPermalink: null,
    providerMetadata: { private: true },
    failureCode: null,
    failureMessage: null,
    failureMetadata: null,
    scheduledAt: null,
    queuedAt: start,
    submittedAt: null,
    publishedAt: null,
    canceledAt: null,
    createdAt: start,
    updatedAt: start,
};

test('a sole channel is selected unless it would hide manual destinations', () => {
    const feed = publishingFeed([account], [queued], {});
    assert.equal(feed.account?.id, account.id);
    assert.ok(!('credentialReference' in account));
    assert.ok(!('providerMetadata' in feed.posts[0]));

    const posts: SelectSocialPost[] = [
        queued,
        { ...queued, id: 2, provider: 'instagram' },
        { ...queued, id: 3, providerAccountKey: 'other' },
    ];
    assert.equal(publishingFeed([account], posts, {}).posts.length, 3);
    const channel = publishingFeed([account], posts, { account: '1' });
    assert.deepEqual(
        channel.posts.map((post) => post.id),
        [1],
    );
    assert.equal(channel.tabs.find((tab) => tab.key === 'all')?.count, 1);
});

test('queue includes older posts and shows upcoming times in order before pagination', () => {
    const history: SelectSocialPost[] = Array.from(
        { length: 21 },
        (_, index) => ({
            ...queued,
            id: 23 - index,
            status: 'published',
            createdAt: later,
            publishedAt: new Date(later.getTime() + index * 1000),
        }),
    );
    const posts: SelectSocialPost[] = [
        ...history,
        { ...queued, status: 'scheduled', scheduledAt: later },
        { ...queued, id: 2 },
    ];
    const queue = publishingFeed([account], posts, {});
    assert.deepEqual(
        queue.posts.map((post) => post.id),
        [2, 1],
    );
    assert.equal(queue.tabs.find((tab) => tab.key === 'sent')?.count, 21);
    const page = publishingFeed([account], posts, { view: 'sent', page: '2' });
    assert.equal(page.pages, 2);
    assert.deepEqual(
        page.posts.map((post) => post.id),
        [23],
    );
    const linked = publishingFeed([account], posts, { view: 'all', post: '2' });
    assert.equal(linked.page, 2);
    assert.ok(linked.posts.some((post) => post.id === 2));
    assert.equal(plannerPosts(posts).length, 23);
});

test('history excludes pending deliveries before paging and keeps failed and canceled attempts', () => {
    const posts: SelectSocialPost[] = [
        queued,
        { ...queued, id: 2, status: 'scheduled', scheduledAt: later },
        { ...queued, id: 3, status: 'created' },
        { ...queued, id: 4, status: 'submitting' },
        { ...queued, id: 5, status: 'submitted', submittedAt: later },
        { ...queued, id: 6, status: 'canceled' },
        ...Array.from({ length: 19 }, (_, index) => ({
            ...queued,
            id: index + 7,
            status: 'failed' as const,
        })),
    ];
    const history = publishingFeed([account], posts, { view: 'history' });
    assert.deepEqual(history.counts, publishingCounts(posts));
    assert.deepEqual(history.counts, {
        queue: 4,
        failed: 19,
        sent: 1,
        history: 21,
        all: 25,
    });
    assert.equal(history.pages, 2);
    assert.equal(history.posts[0].id, 5);
    assert.equal(
        history.posts.filter((post) => post.status === 'failed').length,
        19,
    );
    const page = publishingFeed([account], posts, {
        view: 'history',
        page: '2',
    });
    assert.deepEqual(
        page.posts.map(({ id }) => id),
        [6],
    );
    assert.deepEqual(
        publishingFeed([account], posts, { view: 'queue' }).posts.map(
            ({ id }) => id,
        ),
        [1, 3, 4, 2],
    );
});

test('planner shows actual Zagreb delivery dates, including submissions without a permalink', () => {
    const publishedAt = new Date('2026-12-16T23:10:00Z');
    const posts = plannerPosts([
        {
            ...queued,
            id: 1,
            status: 'published',
            publishedAt,
            submittedAt: start,
            scheduledAt: later,
        },
        {
            ...queued,
            id: 2,
            status: 'submitted',
            provider: 'instagram',
            postType: 'story',
            body: null,
            submittedAt: publishedAt,
        },
        { ...queued, id: 3, status: 'scheduled', scheduledAt: later },
        { ...queued, id: 4 },
        { ...queued, id: 5, status: 'failed' },
        { ...queued, id: 6, status: 'canceled' },
        { ...queued, id: 7, status: 'created' },
    ]);
    assert.deepEqual(
        posts.map((post) => [
            post.id,
            post.fields.plannedDate,
            plannerStatus(post).label,
        ]),
        [
            ['post-1', '2026-12-17', 'Objavljeno'],
            ['post-2', '2026-12-17', 'Provjeri na platformi'],
            ['post-3', '2026-03-21', 'Zakazano'],
            ['post-4', '2026-03-20', 'U redu'],
        ],
    );
    assert.equal(posts[0].time, '00:10');
    assert.equal(posts[0].title, 'Berba');
    assert.equal(posts[1].title, 'gredice');
    assert.ok(!JSON.stringify(posts).includes('private'));
    const filters = {
        query: '',
        channel: '',
        owner: '',
        sectionId: '',
        status: '',
    };
    assert.deepEqual(
        filterPlans(posts, {
            ...filters,
            channel: 'Instagram',
            format: 'story',
        }),
        [posts[1]],
    );
    assert.deepEqual(
        filterPlans(posts, {
            ...filters,
            query: 'tiktok berba',
            status: 'published',
        }),
        [posts[0]],
    );
    assert.deepEqual(
        filterPlans(posts, { ...filters, sectionId: 'private' }),
        [],
    );
    assert.deepEqual(filterPlans(posts, { ...filters, owner: 'Ana' }), []);
});

test('planner groups matching deliveries by Zagreb day and format without leaking full content', () => {
    const source = {
        ...queued,
        body: `${'a'.repeat(120)}private caption`,
        mediaUrls: [{ url: 'https://example.com/private.mp4', type: 'video' }],
        queuedAt: new Date('2026-07-14T22:00:00Z'),
    };
    const other: SelectSocialPost = {
        ...source,
        id: 2,
        provider: 'instagram',
        status: 'published',
        publishedAt: new Date('2026-07-15T17:00:00Z'),
    };
    const posts = plannerPosts([source, other, { ...source, id: 3 }]);
    const cards = calendarEntries(posts);
    assert.deepEqual(
        cards.map((card) => card.id),
        ['post-1', 'post-3'],
    );
    assert.ok(cards[0].kind === 'post');
    assert.deepEqual(cards[0].deliveries, posts.slice(0, 2));
    assert.ok(!JSON.stringify(cards).includes('private'));
    const count = (
        first: Partial<SelectSocialPost>,
        second: Partial<SelectSocialPost>,
    ) =>
        calendarEntries(
            plannerPosts([
                { ...source, ...first },
                { ...other, ...second },
            ]),
        ).length;
    assert.equal(count({ postType: 'story' }, { postType: 'story' }), 1);
    assert.equal(count({ body: ' ' }, { body: null }), 1);
    assert.equal(
        count({ title: 'Berba', body: 'A' }, { title: 'Berba', body: 'B' }),
        2,
    );
    for (const change of [
        { publishedAt: new Date('2026-07-14T21:59:59Z') },
        { postType: 'story' },
        { provider: source.provider },
        { body: `${'a'.repeat(120)}different caption` },
        { url: 'https://example.com' },
        { mediaUrls: [] },
    ] satisfies Partial<SelectSocialPost>[]) {
        assert.equal(count({}, change), 2);
    }
});

test('captionless Stories and feeds require the same valid ordered media or supported link', () => {
    const photo = { url: 'https://example.com/private.jpg', type: 'image' };
    const video = { url: 'https://example.com/private.mp4', type: 'video' };
    const story: SelectSocialPost = {
        ...queued,
        provider: 'facebook',
        postType: 'story',
        body: null,
        mediaUrls: [photo],
    };
    const pair = (
        first: Partial<SelectSocialPost>,
        second: Partial<SelectSocialPost> = {},
    ) =>
        plannerPosts([
            { ...story, ...first },
            {
                ...story,
                ...first,
                id: 2,
                provider: 'instagram',
                providerAccountKey: 'second',
                ...second,
            },
        ]);
    const stories = pair({});
    const grouped = calendarEntries(stories);
    assert.equal(grouped.length, 1);
    assert.equal(grouped[0].title, 'Story bez opisa');
    assert.ok(!JSON.stringify(grouped).includes('private'));
    assert.equal(calendarEntries(stories.slice(1))[0].title, 'second');
    assert.equal(calendarEntries(pair({}, { mediaUrls: [video] })).length, 2);
    for (const mediaUrls of [
        null,
        [],
        {},
        [null],
        [{ url: ' ' }],
        [{ url: 'invalid' }],
        [photo, {}],
    ]) {
        assert.equal(calendarEntries(pair({ mediaUrls })).length, 2);
    }
    const feed: Partial<SelectSocialPost> = {
        postType: 'carousel',
        mediaUrls: [photo, video],
    };
    assert.equal(calendarEntries(pair(feed))[0].title, 'Objava bez opisa');
    assert.equal(
        calendarEntries(pair(feed, { mediaUrls: [video, photo] })).length,
        2,
    );
    const link: Partial<SelectSocialPost> = {
        postType: 'link',
        url: 'https://example.com',
        mediaUrls: [],
    };
    assert.equal(
        calendarEntries(pair(link, { provider: 'linkedin' })).length,
        1,
    );
    assert.equal(calendarEntries(pair(link)).length, 2);
    assert.equal(
        calendarEntries(pair({ ...link, url: ' ' }, { provider: 'linkedin' }))
            .length,
        2,
    );
});

test('sent mixes submitted and published by actual delivery time, keeping failures separate', () => {
    const posts: SelectSocialPost[] = [
        { ...queued, id: 2, status: 'submitted', submittedAt: start },
        { ...queued, id: 1, status: 'published', publishedAt: later },
        { ...queued, id: 3, status: 'failed' },
        { ...queued, id: 4, status: 'canceled' },
    ];
    const ids = (view: string) =>
        publishingFeed([account], posts, { view }).posts.map((post) => post.id);
    assert.deepEqual(ids('sent'), [1, 2]);
    assert.deepEqual(ids('failed'), [3]);
    assert.deepEqual(ids('queue'), []);
    assert.equal(ids('all').length, 4);
});

const instagram: PublishingAccount = {
    ...account,
    id: 2,
    provider: 'instagram',
    defaultDestination: null,
    allowedDestinations: [null, '', '12345'],
};
const photo = 'https://example.com/berba.jpg';
const secondPhoto = 'https://example.com/vrt.jpg';
const video = 'https://example.com/vrt.MP4?version=1';

test('kind filters run before status counts and pagination and survive navigation', () => {
    const story: SelectSocialPost = {
        ...queued,
        provider: 'instagram',
        postType: 'story',
    };
    const posts: SelectSocialPost[] = [
        ...Array.from({ length: 21 }, (_, id) => ({ ...story, id: id + 1 })),
        { ...story, id: 22, status: 'failed' },
        { ...story, id: 23, postType: 'reel' },
        { ...story, id: 24, providerAccountKey: 'other' },
    ];
    const feed = publishingFeed([instagram], posts, {
        account: '2',
        kind: 'story',
        page: '2',
    });
    assert.equal(feed.pages, 2);
    assert.deepEqual(
        feed.posts.map((post) => post.id),
        [21],
    );
    assert.deepEqual(
        feed.tabs.map(({ count }) => count),
        [21, 1, 0, 1, 22],
    );
    assert.equal(
        feed.tabs.find(({ key }) => key === 'failed')?.href,
        '/admin/social-publishing?account=2&view=failed&kind=story',
    );
    assert.equal(
        publishingHref(undefined, 'queue', feed.kind, 2),
        '/admin/social-publishing?account=all&view=queue&kind=story&page=2',
    );
    assert.deepEqual(
        publishingFeed([instagram], posts, { kind: 'feed' }).posts.map(
            (post) => post.id,
        ),
        [23],
    );
    for (const kind of ['unknown', ['feed', 'story']]) {
        const all = publishingFeed([instagram], posts, { kind });
        assert.equal(all.kind, 'all');
        assert.equal(all.tabs[0].count, 23);
        assert.equal(
            all.tabs[0].href,
            '/admin/social-publishing?account=all&view=queue',
        );
    }
});

test('Story expiry is 24 elapsed hours from confirmed publication across a Zagreb clock change', () => {
    const publishedAt = new Date('2026-03-28T15:00:00Z');
    const story: SelectSocialPost = {
        ...queued,
        provider: 'instagram',
        postType: 'story',
        status: 'published',
        scheduledAt: start,
        submittedAt: later,
        publishedAt,
    };
    const [post] = publishingFeed([instagram], [story], { view: 'sent' }).posts;
    assert.equal(
        post.storyExpiresAt?.toISOString(),
        '2026-03-29T15:00:00.000Z',
    );
    assert.equal(post.time, publishedAt);
    const others: SelectSocialPost[] = [
        {
            ...story,
            status: 'submitted',
            providerMetadata: { via: 'buffer', status: 'sent' },
        },
        { ...story, status: 'created' },
        { ...story, status: 'queued' },
        { ...story, status: 'scheduled' },
        { ...story, status: 'submitting' },
        { ...story, status: 'failed' },
        { ...story, status: 'canceled' },
        { ...story, publishedAt: null },
        { ...story, postType: 'reel' },
    ];
    const feed = publishingFeed([instagram], others, { view: 'all' });
    assert.equal(feed.posts.length, others.length);
    for (const item of feed.posts) {
        assert.equal(item.storyExpiresAt, null);
        assert.ok(!('providerMetadata' in item));
    }
});

test('legacy Facebook page videos are feed posts even when requested as Stories', () => {
    const posts: SelectSocialPost[] = [
        {
            ...queued,
            provider: 'facebook',
            postType: 'story',
            providerMetadata: { submittedAs: 'page_video' },
            status: 'published',
            publishedAt: later,
        },
    ];
    const [post] = publishingFeed([], posts, {
        view: 'all',
        kind: 'feed',
    }).posts;
    assert.equal(post.postType, 'video');
    assert.equal(post.storyExpiresAt, null);
    assert.equal(plannerPosts(posts)[0].fields.publishingFormat, 'feed');
    assert.equal(
        publishingFeed([], posts, { view: 'all', kind: 'story' }).posts.length,
        0,
    );
});

test('a planner channel takes precedence over the feed and never guesses between accounts', () => {
    const [single] = initialChannels([account, instagram], account, {
        provider: 'instagram',
        postType: 'image',
        caption: 'Berba',
    });
    assert.equal(single.accountId, instagram.id);
    assert.equal(single.destination, '12345');

    const channels = initialChannels(
        [
            account,
            instagram,
            { ...instagram, id: 3, providerAccountKey: 'vrt' },
        ],
        instagram,
        {
            provider: 'instagram',
            providers: ['instagram', 'tiktok', 'facebook'],
            postType: 'image',
            caption: 'Berba',
        },
    );
    assert.deepEqual(
        channels.map((draft) => draft.provider),
        ['instagram', 'tiktok', 'facebook'],
    );
    assert.equal(new Set(channels.map((draft) => draft.id)).size, 3);
    const [ambiguous, matched, manual] = channels;
    assert.equal(ambiguous.accountId, undefined);
    assert.equal(ambiguous.chooseAccount, true);
    assert.ok(resolveChannel(ambiguous, [photo], '').issue);
    assert.equal(matched.accountId, account.id);
    assert.equal(manual.accountId, undefined);
    assert.equal(manual.destination, '');
    assert.ok(resolveChannel(manual, [photo], '').issue);
});

test('a copy keeps the original destination and ordered media without delivery state', () => {
    const [post] = publishingFeed(
        [account],
        [
            {
                ...queued,
                status: 'published',
                destination: '@vrt',
                postType: 'carousel',
                mediaUrls: [
                    { url: photo },
                    null,
                    { url: 1 },
                    { url: secondPhoto },
                ],
                providerPermalink: 'https://example.com/published',
                publishedAt: later,
            },
        ],
        { view: 'sent' },
    ).posts;
    assert.equal(copiedMedia(post), [photo, secondPhoto].join('\n'));
    assert.equal(copiedMedia({ ...post, mediaUrls: null }), '');
    const [copy] = initialChannels(
        [account, instagram],
        instagram,
        undefined,
        post,
    );
    assert.notEqual(copy.id, String(post.id));
    assert.deepEqual(copy, {
        id: copy.id,
        accountId: account.id,
        provider: post.provider,
        providerAccountKey: post.providerAccountKey,
        destination: '@vrt',
        postType: 'carousel',
    });
    const [manual] = initialChannels([instagram], instagram, undefined, post);
    assert.equal(manual.accountId, undefined);
    assert.equal(manual.providerAccountKey, post.providerAccountKey);
    assert.equal(manual.destination, post.destination);
});

test('automatic formats use provider capabilities and the media supplied', () => {
    const facebook = { ...manualChannel('facebook'), destination: '12345' };
    const link = 'https://example.com';
    assert.equal(resolveChannel(facebook, [], '').target.postType, 'text');
    assert.equal(resolveChannel(facebook, [], link).target.postType, 'link');
    assert.equal(
        resolveChannel(facebook, [photo], link).target.postType,
        'image',
    );
    assert.equal(
        resolveChannel(facebook, [video], '').target.postType,
        'video',
    );
    const carousel = resolveChannel(facebook, [photo, secondPhoto], '');
    assert.equal(carousel.target.postType, 'carousel');
    assert.equal(carousel.target.mediaUrls, undefined);
    assert.deepEqual(carousel.attachments, [photo, secondPhoto]);
    const [draft] = initialChannels([instagram]);
    assert.ok(resolveChannel(draft, [], '').issue);
    assert.equal(
        resolveChannel(draft, [photo, video], '').target.postType,
        'carousel',
    );
});

test('channels without mixed carousels infer the format from the chosen attachment', () => {
    const image = `${photo}?ref=video.mp4`;
    for (const channel of [
        manualChannel('x'),
        manualChannel('facebook'),
        manualChannel('tiktok'),
    ]) {
        const draft = { ...channel, destination: '12345' };
        assert.ok(resolveChannel(draft, [image, video], '').issue);
        const movie = resolveChannel(
            { ...draft, mediaUrl: video },
            [image, video],
            '',
        );
        assert.equal(movie.issue, undefined);
        assert.equal(movie.target.postType, 'video');
        assert.equal(movie.target.mediaUrls, video);
        const still = resolveChannel(
            { ...draft, mediaUrl: image },
            [video, image],
            '',
        );
        assert.equal(still.issue, undefined);
        assert.equal(still.target.postType, 'image');
        assert.equal(still.target.mediaUrls, image);
    }
});

test('a single-media channel requires a current selection from the shared attachments', () => {
    const draft = {
        ...manualChannel('linkedin'),
        destination: 'urn:li:organization:1234',
    };
    const media = [photo, secondPhoto];
    assert.equal(resolveChannel(draft, media, '').chooseMedia, true);
    assert.ok(resolveChannel(draft, media, '').issue);
    assert.ok(resolveChannel({ ...draft, mediaUrl: video }, media, '').issue);
    const chosen = resolveChannel(
        { ...draft, mediaUrl: secondPhoto },
        media,
        '',
    );
    assert.equal(chosen.issue, undefined);
    assert.deepEqual(chosen.attachments, [secondPhoto]);
    assert.equal(chosen.target.mediaUrls, secondPhoto);
});

test('text and link channels exclude shared media and preserve explicit caption overrides', () => {
    const draft = { ...manualChannel('reddit'), destination: 'gardening' };
    const text = resolveChannel(draft, [photo, video], '');
    assert.equal(text.target.postType, 'text');
    assert.equal(text.target.body, undefined);
    assert.equal(text.target.mediaUrls, '');
    assert.deepEqual(text.attachments, []);
    assert.equal(text.issue, undefined);
    for (const body of ['Berba na Redditu', '']) {
        const link = resolveChannel(
            { ...draft, postType: 'link', body },
            [photo],
            'https://example.com',
        );
        assert.equal(link.target.postType, 'link');
        assert.equal(link.target.body, body);
        assert.equal(link.target.mediaUrls, '');
        assert.deepEqual(link.attachments, []);
    }
});

test('history retains specific permission guidance and allows retry after a pre-publish media timeout', () => {
    const facebook = 'Facebooku nedostaje dozvola pages_show_list.';
    const threads = 'Obrada medija traje predugo. Objava nije poslana.';
    const feed = publishingFeed(
        [],
        [
            {
                ...queued,
                id: 2,
                provider: 'facebook',
                status: 'failed',
                failureCode: 'auth_failed',
                failureMessage: facebook,
            },
            {
                ...queued,
                id: 1,
                provider: 'threads',
                status: 'failed',
                failureCode: 'media_not_ready',
                failureMessage: threads,
            },
        ],
        { view: 'failed' },
    );
    assert.deepEqual(
        feed.posts.map((post) => [post.failureMessage, post.retryVersion]),
        [
            [facebook, start.getTime()],
            [threads, start.getTime()],
        ],
    );
});

test('Instagram upload stays in the queue and on its original calendar day without exposing container IDs', () => {
    const post: SelectSocialPost = {
        ...queued,
        provider: 'instagram',
        status: 'submitting',
        destination: '123',
        updatedAt: new Date(start.getTime() + 120000),
        providerMetadata: {
            instagramProcessing: {
                startedAt: start.getTime(),
                containerIds: ['999888777'],
                phase: 'processing',
            },
        },
    };
    const feed = publishingFeed([], [post], {});
    const item = feed.posts[0];
    assert.equal(item.mediaProcessing, 'processing');
    assert.equal(item.nextCheckAt, post.updatedAt.getTime() + 60_000);
    assert.deepEqual(item.time, start);
    assert.equal(item.retryVersion, null);
    assert.equal(item.failureMessage, null);
    assert.equal(item.uncertain, false);
    assert.equal(plannerPosts([post])[0].fields.status, 'processing');
    assert.doesNotMatch(JSON.stringify(feed), /999888777|instagramProcessing/);
});

test('legacy Instagram processing timeouts are safe to retry only with the exact pre-publish message and no receipt', () => {
    const timeout: SelectSocialPost = {
        ...queued,
        provider: 'instagram',
        status: 'failed',
        failureCode: 'provider_unavailable',
        failureMessage:
            'Instagram nije potvrdio završetak obrade medija. Slanje nije potvrđeno. Prije ponovnog slanja provjeri objavu na odredišnom kanalu.',
    };
    const history = (patch: Partial<SelectSocialPost>) =>
        publishingFeed([], [{ ...timeout, ...patch }], { view: 'failed' })
            .posts[0];
    const failure = history({});
    assert.match(failure.failureMessage ?? '', /Objava nije poslana/);
    assert.equal(failure.retryVersion, start.getTime());
    for (const patch of [
        { failureMessage: 'instagram publish request failed.' },
        { providerSubmissionId: '987' },
        { submittedAt: start },
        { failureMetadata: { status: 500 } },
    ]) {
        assert.equal(history(patch).retryVersion, null);
        assert.equal(history(patch).uncertain, true);
    }
});
