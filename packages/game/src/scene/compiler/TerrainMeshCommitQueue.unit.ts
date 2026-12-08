import assert from 'node:assert/strict';
import test from 'node:test';
import { TerrainMeshCommitQueue } from './TerrainMeshCommitQueue';

function frameHarness(hasStartupHeadroom?: () => boolean) {
    const scheduled = new Map<number, () => void>();
    let time = 0;
    let id = 0;
    const queue = new TerrainMeshCommitQueue(
        (callback) => {
            scheduled.set(++id, callback);
            return id;
        },
        (handle) => scheduled.delete(handle),
        () => time,
        hasStartupHeadroom,
    );
    return {
        queue,
        scheduled,
        advanceTime: (duration: number) => {
            time += duration;
        },
        nextFrame() {
            const frame = scheduled.entries().next().value;
            assert.ok(frame);
            const [handle, callback] = frame;
            scheduled.delete(handle);
            callback();
        },
    };
}

test('terrain commits favor the center of the viewport and bound each batch', () => {
    const harness = frameHarness();
    const committed: number[] = [];
    for (const distance of [9, 2, 1, 4, 3, 5]) {
        harness.queue.enqueue(distance, () => committed.push(distance));
    }
    assert.equal(harness.scheduled.size, 1);
    harness.nextFrame();
    assert.deepEqual(committed, [1, 2, 3, 4]);
    harness.nextFrame();
    assert.deepEqual(committed, [1, 2, 3, 4, 5, 9]);
    assert.equal(harness.scheduled.size, 0);
});

test('startup headroom allows six commits until the guard closes', () => {
    let hasHeadroom = true;
    const harness = frameHarness(() => hasHeadroom);
    const committed: number[] = [];
    for (let priority = 10; priority >= 0; priority--)
        harness.queue.enqueue(priority, () => committed.push(priority));
    harness.nextFrame();
    assert.deepEqual(committed, [0, 1, 2, 3, 4, 5]);
    hasHeadroom = false;
    harness.nextFrame();
    assert.deepEqual(committed, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    harness.nextFrame();
    assert.equal(committed.at(-1), 10);
});

test('terrain commits yield after the per-frame CPU budget even with headroom', () => {
    const harness = frameHarness(() => true);
    let commits = 0;
    harness.queue.enqueue(0, () => {
        commits++;
        harness.advanceTime(5);
    });
    harness.queue.enqueue(0, () => commits++);
    harness.nextFrame();
    assert.equal(commits, 1);
    harness.nextFrame();
    assert.equal(commits, 2);
});

test('removing a terrain chunk cancels its pending commit and idle frame', () => {
    const harness = frameHarness();
    const forget = harness.queue.enqueue(0, () => assert.fail('stale commit'));
    forget();
    assert.equal(harness.scheduled.size, 0);
    harness.queue.enqueue(0, () => undefined);
    harness.nextFrame();
    assert.equal(harness.scheduled.size, 0);
});
