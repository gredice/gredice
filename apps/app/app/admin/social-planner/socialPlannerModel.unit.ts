import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { documentDraft } from '../knowledge/knowledgeModel';
import {
    changeMonth,
    createPlan,
    filterPlans,
    moveMedia,
    planFormat,
    planHandoff,
    plannerChannels,
    plannerDate,
    plannerDateLabel,
    plannerSchedule,
    planProviders,
    validPlanCaption,
} from './socialPlannerModel';

const sample: KnowledgeItem = {
    ...createPlan('space'),
    id: 'sample',
    version: 7,
    title: 'Čili i rajčice',
    body: 'Povjerljivo [slika](/api/knowledge/files/a)',
    tags: ['Jesen'],
    trashedAt: null,
    fields: {
        status: 'review',
        channels: ['Instagram', 'Facebook', 'Story', 'Lokalni portal'],
        owner: 'Tomislav',
        plannedDate: '2026-10-25',
        media: ['a', 'b'],
        caption: '  Jutarnja berba  ',
        properties: { 'Post name': 'Čili' },
    },
    updatedAt: new Date(),
    updatedBy: 'a',
};

test('editorial dates use real days, reject invalid dates and roll over years', () => {
    assert.equal(plannerDate('2026-02-29'), '');
    assert.equal(plannerDate('2028-02-29'), '2028-02-29');
    assert.equal(plannerDate('2026-04-04T00:00:00Z'), '');
    assert.equal(plannerDateLabel(undefined), 'Bez datuma');
    assert.equal(changeMonth('2026-12', 1), '2027-01');
    assert.equal(changeMonth('2026-01', -1), '2025-12');
    assert.equal(changeMonth('9999-12', 1), '9999-12');
});

test('calendar suggestions stay on the selected Zagreb day even late in the evening', () => {
    const now = Date.parse('2026-07-14T21:50:00Z');
    assert.equal(
        new Date(plannerSchedule('2026-07-14', now)).toISOString(),
        '2026-07-14T21:51:00.000Z',
    );
    assert.equal(
        new Date(plannerSchedule('2026-07-15', now)).toISOString(),
        '2026-07-15T10:00:00.000Z',
    );
    assert.equal(plannerSchedule('2026-07-13', now), '');
});

test('legacy LinkedIn labels share a channel filter and selection', () => {
    const legacy = { ...sample, fields: { channels: ['Linkedin'] } };
    assert.deepEqual(
        plannerChannels([legacy]).filter(
            (label) => label.toLowerCase() === 'linkedin',
        ),
        ['LinkedIn'],
    );
    const filters = {
        owner: '',
        query: '',
        channel: 'LinkedIn',
        status: '',
        sectionId: '',
    };
    assert.deepEqual(filterPlans([legacy], filters), [legacy]);
});

test('filter respects channel, owner, section, archived state, and Croatian normalization', () => {
    const filters = {
        query: 'cili jesen BERBA',
        status: 'review',
        channel: 'Instagram',
        owner: 'Tomislav',
        sectionId: 'space',
    };
    const items: KnowledgeItem[] = [
        sample,
        { ...sample, trashedAt: new Date() },
        { ...sample, kind: 'project' },
        { ...sample, sectionId: 'other' },
    ];
    assert.deepEqual(filterPlans(items, filters), [sample]);
    for (const key of Object.keys(filters))
        assert.deepEqual(filterPlans(items, { ...filters, [key]: 'none' }), []);
    assert.ok(plannerChannels(items).includes('Lokalni portal'));
    assert.ok(!plannerChannels(items).includes('Story'));
});

test('format filtering keeps old Story plans and leaves free-form content types alone', () => {
    const feed: KnowledgeItem = {
        ...sample,
        fields: {
            ...sample.fields,
            channels: ['Instagram'],
            contentType: 'Video',
        },
    };
    const both: KnowledgeItem = {
        ...sample,
        fields: { ...sample.fields, publishingFormat: 'both' },
    };
    const filters = {
        query: '',
        status: '',
        channel: '',
        owner: '',
        sectionId: '',
    };
    for (const plan of [sample, feed, both]) {
        assert.deepEqual(
            filterPlans([feed, both, sample], {
                ...filters,
                format: planFormat(plan.fields),
            }),
            [plan],
        );
    }
    assert.equal(planFormat({ channels: [' STORY '] }), 'story');
    assert.equal(
        planFormat({ ...sample.fields, publishingFormat: 'feed' }),
        'feed',
    );
    assert.deepEqual(planHandoff(feed, true, 'instagram', '7'), {
        caption: 'Jutarnja berba',
        provider: 'instagram',
        postType: 'image',
    });
});

test('editing preserves imported metadata, version and order without mutating the source', () => {
    const draft = documentDraft(sample);
    const media = draft.fields.media ?? [];
    assert.equal(draft.version, 7);
    assert.deepEqual(draft.fields.properties, { 'Post name': 'Čili' });
    assert.deepEqual(moveMedia(media, 1, -1), ['b', 'a']);
    assert.deepEqual(moveMedia(media, 0, -1), ['a', 'b']);
    assert.deepEqual(sample.fields.media, ['a', 'b']);
    assert.equal(createPlan('space', '2026-01-02').fields.status, 'idea');
});

test('a legacy Story plan hands off each supported channel once and never falls back to a feed', () => {
    const withChannels = (channels: string[]) => ({
        ...sample,
        fields: { ...sample.fields, channels },
    });
    assert.deepEqual(
        planHandoff(
            withChannels([
                'Facebook',
                'TikTok',
                'Story',
                'instagram',
                'Lokalni portal',
                'Instagram',
            ]),
            true,
            'all',
            '7',
        ),
        {
            caption: 'Jutarnja berba',
            provider: 'instagram',
            postType: 'story',
            format: 'story',
            providers: ['instagram', 'facebook'],
        },
    );
    for (const channels of [
        [],
        ['Story'],
        ['Story', 'TikTok', 'LinkedIn'],
        ['Instagram', 'instagram', 'Story'],
    ]) {
        assert.equal(
            planHandoff(withChannels(channels), true, 'all', '7'),
            null,
        );
    }
});

test('Story excludes unsupported channels while both keeps them for regular posts', () => {
    const story: KnowledgeItem = {
        ...sample,
        fields: {
            ...sample.fields,
            publishingFormat: 'story',
            channels: ['Instagram', 'TikTok'],
        },
    };
    assert.equal(planHandoff(story, true, 'tiktok', '7'), null);
    assert.equal(planHandoff(story, true, 'instagram', '7')?.postType, 'story');
    const both: KnowledgeItem = {
        ...story,
        fields: { ...story.fields, publishingFormat: 'both' },
    };
    assert.deepEqual(planHandoff(both, true, 'all', '7'), {
        caption: 'Jutarnja berba',
        provider: 'instagram',
        postType: 'image',
        format: 'both',
        providers: ['instagram', 'tiktok'],
    });
    assert.equal(planHandoff(both, true, 'instagram', '7')?.format, 'both');
    assert.equal(planHandoff(both, true, 'tiktok', '7')?.format, 'feed');
});

test('only the designated caption reaches a supported composer on the reviewed version', () => {
    assert.deepEqual(
        planProviders(sample.fields.channels).map((p) => p.name),
        ['instagram', 'facebook'],
    );
    assert.deepEqual(planHandoff(sample, true, 'instagram', '7'), {
        caption: 'Jutarnja berba',
        provider: 'instagram',
        postType: 'story',
        format: 'story',
    });
    assert.equal(planHandoff(sample, true, 'reddit', '7'), null);
    assert.equal(planHandoff(sample, true, 'story', '7'), null);
});

for (const channel of ['instagram', 'all']) {
    test(`handoff for ${channel} requires edit access and a current review-ready caption`, () => {
        assert.equal(planHandoff(sample, false, channel, '7'), null);
        assert.equal(planHandoff(sample, true, channel, '6'), null);
        assert.equal(
            planHandoff(
                { ...sample, trashedAt: new Date() },
                true,
                channel,
                '7',
            ),
            null,
        );
        assert.equal(
            planHandoff({ ...sample, kind: 'page' }, true, channel, '7'),
            null,
        );
        for (const status of ['idea', 'draft', 'published']) {
            assert.equal(
                planHandoff(
                    { ...sample, fields: { ...sample.fields, status } },
                    true,
                    channel,
                    '7',
                ),
                null,
            );
        }
        for (const caption of [
            '  ',
            '/api/knowledge/files/example',
            'https://app.gredice.com/admin/knowledge/a',
            'notion-file-block://example',
        ]) {
            assert.equal(validPlanCaption(caption), false);
            assert.equal(
                planHandoff(
                    { ...sample, fields: { ...sample.fields, caption } },
                    true,
                    channel,
                    '7',
                ),
                null,
            );
        }
    });
}

test('saved plan ordering respects filters, Croatian titles, stable ties and unscheduled posts', () => {
    const filters = {
        query: '',
        owner: '',
        channel: '',
        status: 'review',
        sectionId: '',
    };
    const plans = [
        {
            ...sample,
            id: 'missing',
            title: 'Žetva',
            fields: { status: 'review' },
        },
        {
            ...sample,
            id: 'june',
            title: 'Objava 10',
            fields: { status: 'review', plannedDate: '2026-06-01' },
        },
        {
            ...sample,
            id: 'hidden',
            fields: { status: 'draft', plannedDate: '2026-11-02' },
        },
        { ...sample, id: 'oct', title: 'Objava 2' },
        { ...sample, id: 'same', title: 'Čili' },
    ];
    const original = structuredClone(plans);
    const ids = (key: string, descending = false) =>
        filterPlans(plans, filters, { key, descending }).map((p) => p.id);
    assert.deepEqual(ids('plannedDate'), ['june', 'oct', 'same', 'missing']);
    assert.deepEqual(ids('plannedDate', true), [
        'oct',
        'same',
        'june',
        'missing',
    ]);
    assert.deepEqual(ids('title'), ['same', 'oct', 'june', 'missing']);
    assert.deepEqual(ids('title', true), ['missing', 'june', 'oct', 'same']);
    assert.deepEqual(
        filterPlans(plans, filters).map((p) => p.id),
        ['same', 'oct', 'june', 'missing'],
    );
    assert.deepEqual(plans, original);
});
