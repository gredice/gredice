import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    getNewYearShowMoment,
    newYearArrivalSeconds,
    newYearCountdownFrom,
    newYearFireworksStartAt,
    newYearShowTotalSeconds,
} from './newYearShowTimeline';

test('arrives, counts down from ten and then lights up', () => {
    assert.deepEqual(getNewYearShowMoment(0), {
        stage: 'arrival',
        count: null,
    });
    const counts = Array.from(
        { length: newYearCountdownFrom },
        (_, index) => getNewYearShowMoment(newYearArrivalSeconds + index).count,
    );
    assert.deepEqual(counts, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    assert.equal(
        getNewYearShowMoment(newYearFireworksStartAt - 0.001).count,
        1,
    );
    assert.equal(
        getNewYearShowMoment(newYearFireworksStartAt).stage,
        'fireworks',
    );
});

test('the fireworks last two minutes', () => {
    assert.equal(newYearShowTotalSeconds - newYearFireworksStartAt, 120);
    assert.equal(
        getNewYearShowMoment(newYearShowTotalSeconds - 0.001).stage,
        'fireworks',
    );
    assert.equal(
        getNewYearShowMoment(newYearShowTotalSeconds).stage,
        'finished',
    );
});
