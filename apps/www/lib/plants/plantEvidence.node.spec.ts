import assert from 'node:assert/strict';
import test from 'node:test';
import {
    type CalendarReview,
    calendarDigest,
    currentCalendarReview,
    type PlantObservation,
    publishedObservations,
} from './plantEvidence';
import { plantGuides } from './plantGuides';
import { calendarRegion } from './regionalCalendar';

const today = '2000-03-01';
const plant = { id: -1, calendar: { sowing: [{ start: 2, end: 3 }] } };
const review: CalendarReview = {
    plantId: plant.id,
    region: calendarRegion,
    calendarDigest: calendarDigest(plant.calendar),
    reviewer: 'Test',
    role: 'Test',
    scope: 'Test',
    sourceUrl: 'https://example.invalid/test',
    reviewedOn: '2000-02-29',
    reviewBefore: '2000-06-01',
};

test('a calendar review covers only the exact dated, sourced regional windows', () => {
    assert.equal(currentCalendarReview(plant, today, []), undefined);
    assert.equal(
        currentCalendarReview(plant, today, [review])?.reviewedOn,
        review.reviewedOn,
    );
    assert.equal(
        currentCalendarReview({ ...plant, id: -2 }, today, [review]),
        undefined,
    );
    assert.equal(
        currentCalendarReview(plant, review.reviewBefore, [review]),
        undefined,
    );
    for (const override of [
        { scope: ' ' },
        { reviewer: '' },
        { role: '' },
        { reviewedOn: '2000-02-31' },
        { reviewedOn: '2000-03-02' },
        { sourceUrl: 'javascript:void(0)' },
        { sourceUrl: 'https://secret@example.invalid' },
    ]) {
        assert.equal(
            currentCalendarReview(plant, today, [{ ...review, ...override }]),
            undefined,
        );
    }
    const edited = { ...plant, calendar: { sowing: [{ start: 2.5, end: 3 }] } };
    assert.equal(currentCalendarReview(edited, today, [review]), undefined);
    for (const calendar of [
        {},
        { sowing: [] },
        { sowing: [{ start: 0, end: 3 }] },
    ]) {
        assert.equal(
            currentCalendarReview({ ...plant, calendar }, today, [
                { ...review, calendarDigest: calendarDigest(calendar) },
            ]),
            undefined,
        );
    }
});

test('public observations require attribution, valid chronology and separate photo permission', () => {
    const entry: PlantObservation = {
        plantId: plant.id,
        author: 'Test',
        location: 'Test',
        text: 'Test',
        observedOn: '2000-02-28',
        reviewedOn: today,
        reviewer: 'Test',
        role: 'Test',
        approvedForPublication: true,
        photo: {
            image: { src: '/test', width: 1, height: 1 },
            alt: 'Test',
            credit: 'Test',
            approvedForPublication: false,
        },
    };
    assert.deepEqual(publishedObservations(plant.id, today, []), []);
    assert.deepEqual(publishedObservations(-2, today, [entry]), []);
    for (const changes of [
        { author: '' },
        { text: ' ' },
        { location: '' },
        { reviewer: '' },
        { approvedForPublication: false },
        { observedOn: '2000-03-02' },
        { reviewedOn: '2000-03-02' },
        { observedOn: '2000-02-30' },
    ]) {
        assert.deepEqual(
            publishedObservations(plant.id, today, [{ ...entry, ...changes }]),
            [],
        );
    }
    const [withoutPhoto] = publishedObservations(plant.id, today, [entry]);
    assert.ok(withoutPhoto);
    assert.equal(withoutPhoto.photo, undefined);
    assert.ok(entry.photo);
    const approved = { ...entry.photo, approvedForPublication: true };
    assert.equal(
        publishedObservations(plant.id, today, [
            { ...entry, photo: approved },
        ])[0]?.photo,
        approved,
    );
});

test('related links use only matching published guides, including after withdrawal', () => {
    const plan = {
        slug: 'planovi-sadnje',
        title: 'Test',
        topic: 'plans',
    } as const;
    const topic = {
        slug: 'novosti/salata-ide-u-cvijet',
        title: 'Test',
        topic: 'growing',
    } as const;
    const monthly = {
        slug: 'novosti/sto-sijati-i-saditi-u-rujnu',
        title: 'Test',
        topic: 'season',
    } as const;
    const guides = [plan, topic, monthly];
    assert.deepEqual(plantGuides(guides), [plan, monthly]);
    assert.deepEqual(plantGuides(guides, 'salata'), [plan, topic]);
    assert.deepEqual(plantGuides(guides, 'rajcica'), [plan]);
    assert.deepEqual(plantGuides(guides, 'other'), []);
    assert.deepEqual(plantGuides([], 'salata'), []);
    assert.deepEqual(plantGuides([topic]), []);
    assert.deepEqual(
        plantGuides([{ ...topic, topic: 'stories' }], 'salata'),
        [],
    );
});
