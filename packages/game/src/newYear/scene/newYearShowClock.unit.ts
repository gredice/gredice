import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNewYearShowStore } from '../newYearShowStore';
import {
    createNewYearShowClock,
    getNewYearShowClock,
} from './newYearShowClock';

test('follows the wall clock from the second it starts at', () => {
    const clock = createNewYearShowClock(12);
    assert.equal(clock.tick(100), 12);
    assert.equal(clock.tick(100.5), 12.5);
    assert.equal(clock.tick(101.5), 13.5);
});

test('a hidden page holds the show and it goes on from there', () => {
    const clock = createNewYearShowClock();
    clock.tick(10);
    clock.tick(11);
    clock.pause();
    assert.equal(clock.read(), 1);
    assert.equal(clock.tick(500), 1);
    assert.equal(clock.tick(500.25), 1.25);
});

test('a sleep nobody announced does not eat the show', () => {
    const clock = createNewYearShowClock();
    clock.tick(0);
    assert.ok(clock.tick(3_600) <= 2);
    const seconds = clock.read();
    assert.equal(clock.tick(3_599), seconds);
});

test('a scene that mounts again continues the same show', () => {
    const store = createNewYearShowStore();
    store.getState().start({ startAtSeconds: 5 });
    const clock = getNewYearShowClock(store);
    clock.tick(0);
    clock.tick(1);
    assert.equal(getNewYearShowClock(store), clock);
    assert.equal(getNewYearShowClock(store).read(), 6);

    store.getState().leave();
    store.getState().start();
    assert.equal(getNewYearShowClock(store).read(), 0);
});
