import assert from 'node:assert/strict';
import test from 'node:test';
import type { SelectSocialPost } from '@gredice/storage';
import { publishingAccount, publishingFeed } from './publishingModel';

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
