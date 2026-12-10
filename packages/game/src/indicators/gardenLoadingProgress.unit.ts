import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateGardenLoadingProgress as estimate } from './gardenLoadingProgress';

test('time estimates stop within the actual startup milestone', () => {
    const start = estimate('runtime', 0, 0);
    const middle = estimate('runtime', 400, 0);
    const stalled = estimate('runtime', 60_000, 0);
    assert(start.value < middle.value);
    assert(middle.value < stalled.value);
    assert.equal(stalled.animating, false);
    assert.equal(stalled.value, estimate('garden', 0, 0).value);
    assert(estimate('scene', 60_000, 1).value < 100);
});

test('most model progress is earned by decoding actual resources', () => {
    const waiting = estimate('models', 60_000, 0);
    const halfway = estimate('models', 0, 0.5);
    const stalledHalfway = estimate('models', 60_000, 0.5);
    assert(waiting.value < halfway.value);
    assert(halfway.value < stalledHalfway.value);
    assert(stalledHalfway.value < estimate('scene', 0, 1).value);
});
