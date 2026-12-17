import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublishingFormat } from '../../../src/social/publishingFormats';
import { type ChannelDraft, initialChannels } from './composerModel';
import { composerPlacements } from './composerPlacements';
import { mediaPosition } from './socialFrame';

const instagram: ChannelDraft = {
    id: 'ig',
    provider: 'instagram',
    accountId: 7,
    providerAccountKey: 'vrt',
    destination: '12345',
    body: 'Berba',
};
const photo = 'https://example.com/feed.jpg';
const video = 'https://example.com/story.mp4';

function compose(
    drafts: ChannelDraft[],
    format: PublishingFormat,
    retryIds?: Set<string>,
) {
    return composerPlacements(
        drafts,
        format,
        [photo],
        '',
        [video],
        'Danas',
        retryIds,
    );
}

test('one account produces independent feed and Story targets under a single chip', () => {
    const { channels, placements } = compose([instagram], 'both');
    assert.equal(channels.length, 1);
    assert.equal(channels[0].issue, undefined);
    assert.deepEqual(
        placements.map(({ placement, target, attachments }) => [
            placement,
            target.accountId,
            target.postType,
            target.body,
            attachments,
        ]),
        [
            ['feed', 7, 'image', 'Berba', [photo]],
            ['story', 7, 'story', 'Danas', [video]],
        ],
    );
    assert.notEqual(placements[0].target.id, placements[1].target.id);
    assert.equal(placements[1].target.mediaUrls, video);
});

test('a Story needs its own current asset selection and can clear shared Story text', () => {
    const draft: ChannelDraft = {
        ...instagram,
        mediaUrl: photo,
        postType: 'image',
    };
    const resolve = (channel: ChannelDraft) =>
        composerPlacements(
            [channel],
            'both',
            [photo, video],
            '',
            [photo, video],
            'Danas',
        );
    const unselected = resolve(draft);
    assert.ok(unselected.channels[0].issue);
    assert.equal(unselected.placements[0].issue, undefined);
    assert.deepEqual(unselected.placements[1].attachments, []);
    const selected = resolve({
        ...draft,
        story: { body: '', mediaUrl: video },
    });
    assert.equal(selected.channels[0].issue, undefined);
    assert.deepEqual(
        selected.placements.map(({ target }) => [
            target.body,
            target.mediaUrls,
        ]),
        [
            ['Berba', photo],
            ['', video],
        ],
    );
});

test('Story-only selection skips incompatible destinations without posting to the feed', () => {
    const direct: ChannelDraft = {
        ...instagram,
        id: 'fb',
        provider: 'facebook',
    };
    const buffered = {
        ...direct,
        id: 'buffer',
        destination:
            'https://publish.buffer.com/channels/1234567890abcdef12345678/queue',
    };
    const tiktok: ChannelDraft = {
        ...instagram,
        id: 'tt',
        provider: 'tiktok',
        destination: '@vrt',
    };
    const drafts = [direct, tiktok, buffered];
    const story = compose(drafts, 'story');
    assert.deepEqual(
        story.placements.map(({ channel }) => channel.id),
        ['fb', 'buffer'],
    );
    assert.equal(story.channels[0].issue, undefined);
    assert.ok(story.channels[1].issue);
    assert.deepEqual(
        compose(drafts, 'both').placements.map(({ channel, placement }) => [
            channel.id,
            placement,
        ]),
        [
            ['fb', 'feed'],
            ['fb', 'story'],
            ['tt', 'feed'],
            ['buffer', 'feed'],
            ['buffer', 'story'],
        ],
    );
});

test('duplicate drafts for one destination can select different placements', () => {
    const drafts: ChannelDraft[] = [
        { ...instagram, format: 'feed' },
        {
            ...instagram,
            id: 'copy',
            format: 'story',
            story: { body: 'Posebno' },
        },
    ];
    const { placements } = compose(drafts, 'both');
    assert.deepEqual(
        placements.map(({ channel, placement, target }) => [
            channel.id,
            placement,
            target.body,
        ]),
        [
            ['ig', 'feed', 'Berba'],
            ['copy', 'story', 'Posebno'],
        ],
    );
    const retry = compose(drafts, 'both', new Set([placements[1].target.id]));
    assert.deepEqual(
        retry.placements.map(({ target }) => target),
        [placements[1].target],
    );
});

test('retrying either placement cannot reintroduce the successful sibling, even after switching formats', () => {
    const drafts = [instagram];
    const { placements } = compose(drafts, 'both');
    for (const { placement, target } of placements) {
        const failed = new Set([target.id]);
        const retry = compose(drafts, 'both', failed);
        assert.deepEqual(
            retry.placements.map((item) => item.target),
            [target],
        );
        const other = placement === 'story' ? 'feed' : 'story';
        assert.deepEqual(compose(drafts, other, failed).placements, []);
    }
    assert.deepEqual(compose(drafts, 'both', new Set()).placements, []);
});

test('a copied Story can become a regular image post without retaining its old format', () => {
    const drafts = initialChannels([], undefined, undefined, {
        id: 21,
        provider: 'instagram',
        providerAccountKey: 'vrt',
        destination: '12345',
        status: 'published',
        postType: 'story',
        body: 'Danas',
        title: null,
        url: null,
        mediaUrls: [{ url: photo }],
        scheduledAt: null,
        nextCheckAt: null,
        uncertain: false,
        retryVersion: null,
        failureMessage: null,
        providerPermalink: null,
        time: new Date('2026-01-01'),
        storyExpiresAt: new Date('2026-01-02'),
    });
    assert.equal(
        compose(drafts, 'feed').placements[0].target.postType,
        'image',
    );
    assert.equal(
        compose(drafts, 'story').placements[0].target.postType,
        'story',
    );
});

test('unedited media fits inside the frame with centered letterboxing', () => {
    assert.deepEqual(mediaPosition(1080, 1920, 1920, 1080), {
        x: 0,
        y: 656.25,
        width: 1080,
        height: 607.5,
    });
    assert.deepEqual(mediaPosition(1080, 1080, 500, 1000), {
        x: 270,
        y: 0,
        width: 540,
        height: 1080,
    });
});

test('a crop covers the frame and uses the selected horizontal or vertical position', () => {
    assert.deepEqual(
        mediaPosition(1080, 1920, 1000, 1000, { ratio: '9:16', x: 25, y: 50 }),
        {
            x: -210,
            y: 0,
            width: 1920,
            height: 1920,
        },
    );
    assert.deepEqual(
        mediaPosition(1080, 1080, 500, 1000, { ratio: '1:1', x: 50, y: 100 }),
        {
            x: 0,
            y: -1080,
            width: 1080,
            height: 2160,
        },
    );
});

test('changing a Story destination to a direct Facebook page never silently sends a feed post', () => {
    const draft: ChannelDraft = {
        ...instagram,
        provider: 'facebook',
        format: 'story',
    };
    const { placements } = compose([draft], 'both');
    assert.equal(placements.length, 1);
    assert.equal(placements[0].target.postType, 'story');
    assert.equal(placements[0].issue, undefined);
});
