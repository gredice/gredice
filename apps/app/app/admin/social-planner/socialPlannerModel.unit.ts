import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { documentDraft } from '../knowledge/knowledgeModel';
import {
    changeMonth,
    createPlan,
    filterPlans,
    moveMedia,
    planHandoff,
    plannerChannels,
    plannerDate,
    plannerDateLabel,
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

test('multi-channel handoff includes each supported planned provider once', () => {
    const withChannels = (channels: string[]) => ({
        ...sample,
        fields: { ...sample.fields, channels },
    });
    assert.deepEqual(
        planHandoff(
            withChannels([
                'Facebook',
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
            postType: 'image',
            providers: ['instagram', 'facebook'],
        },
    );
    for (const channels of [
        [],
        ['Story'],
        ['Instagram', 'instagram', 'Story'],
    ]) {
        assert.equal(
            planHandoff(withChannels(channels), true, 'all', '7'),
            null,
        );
    }
});

test('only the designated caption reaches a supported composer on the reviewed version', () => {
    assert.deepEqual(
        planProviders(sample.fields.channels).map((p) => p.name),
        ['instagram', 'facebook'],
    );
    assert.deepEqual(planHandoff(sample, true, 'instagram', '7'), {
        caption: 'Jutarnja berba',
        provider: 'instagram',
        postType: 'image',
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
