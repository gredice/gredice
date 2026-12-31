import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNewYearShowStore } from './newYearShowStore';
import {
    newYearArrivalSeconds,
    newYearFireworksStartAt,
    newYearShowTotalSeconds,
} from './newYearShowTimeline';

test('runs from the arrival to the recap', () => {
    const store = createNewYearShowStore();
    const { advanceTo, closeRecap, start } = store.getState();
    start();
    assert.equal(store.getState().stage, 'arrival');
    advanceTo(newYearArrivalSeconds + 0.5);
    assert.equal(store.getState().count, 10);
    advanceTo(newYearFireworksStartAt);
    assert.equal(store.getState().stage, 'fireworks');
    assert.equal(store.getState().recapOpen, false);
    advanceTo(newYearShowTotalSeconds);
    assert.equal(store.getState().stage, 'finished');
    assert.equal(store.getState().recapOpen, true);
    closeRecap();
    assert.equal(store.getState().stage, 'idle');
    assert.equal(store.getState().recapOpen, false);
});

test('renders only when the count or the stage changes', () => {
    const store = createNewYearShowStore();
    store.getState().start();
    let changes = 0;
    store.subscribe(() => {
        changes += 1;
    });
    for (let seconds = 0; seconds < newYearShowTotalSeconds + 5; seconds += 0.1)
        store.getState().advanceTo(seconds);
    // Ten counts, the fireworks and the end.
    assert.equal(changes, 12);
});

test('leaving opens the recap, a reset does not', () => {
    const store = createNewYearShowStore();
    store.getState().start({ startAtSeconds: 30 });
    store.getState().leave();
    assert.equal(store.getState().stage, 'idle');
    assert.equal(store.getState().recapOpen, true);
    store.getState().closeRecap();
    store.getState().start();
    store.getState().reset();
    assert.equal(store.getState().stage, 'idle');
    assert.equal(store.getState().recapOpen, false);
});

test('a late frame cannot bring a show back', () => {
    const store = createNewYearShowStore();
    store.getState().start();
    store.getState().leave();
    store.getState().advanceTo(40);
    assert.equal(store.getState().stage, 'idle');
});

test('every start is a new show that looks straight ahead', () => {
    const store = createNewYearShowStore();
    store.getState().start();
    const { look, showId } = store.getState();
    look.yaw = 1;
    look.pitch = 0.5;
    store.getState().start({ startAtSeconds: 50 });
    assert.equal(store.getState().showId, showId);
    assert.equal(store.getState().stage, 'arrival');
    store.getState().leave();
    store.getState().start({ startAtSeconds: 50 });
    assert.equal(store.getState().showId, showId + 1);
    assert.equal(store.getState().stage, 'fireworks');
    assert.equal(store.getState().look, look);
    assert.deepEqual(look, { yaw: 0, pitch: 0 });
});
