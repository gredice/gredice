import assert from 'node:assert/strict';
import test from 'node:test';
import type { Object3D } from 'three';
import { CameraFrame } from '../../spatial/cameraFrame';
import { ModelLodScheduler } from './modelLodScheduler';

function createScene() {
    let now = 0;
    const scheduler = new ModelLodScheduler(() => now);
    const camera = new CameraFrame();
    const tick = (ms: number, cost = 0, focus = false) => {
        now += ms;
        return scheduler.update(camera, ms / 1000, focus, cost);
    };
    return {
        scheduler,
        camera,
        tick,
        spend: (ms: number) => {
            now += ms;
        },
    };
}

test('camera motion coalesces into one current pass after the quiet period, including reversal and replacement', () => {
    const { scheduler, camera, tick } = createScene();
    const seen: number[] = [];
    scheduler.subscribe({
        kind: 'instances',
        update(frame) {
            seen.push(frame.zoom);
            return false;
        },
    });
    camera.zoom = 70;
    assert.equal(tick(16), undefined);
    for (const zoom of [80, 120, 300, 240, 100, 70]) {
        camera.zoom = zoom;
        camera.version++;
        assert.equal(tick(20), 120);
    }
    assert.equal(tick(100), 20);
    assert.deepEqual(seen, [70]);
    assert.equal(tick(20), undefined);
    assert.deepEqual(seen, [70, 70]);
    const replacement = new CameraFrame();
    replacement.version = camera.version;
    assert.equal(scheduler.update(replacement, 0.016, false, 0), 120);
    assert.deepEqual(seen, [70, 70]);
});

test('geometry completions queue once, never resurrect removed jobs, and stay local to the root', () => {
    const a = createScene();
    const b = createScene();
    let calls = 0;
    const job = a.scheduler.subscribe({
        kind: 'instances',
        update: () => {
            calls++;
            return false;
        },
    });
    assert.equal(b.tick(10), undefined);
    assert.equal(calls, 0);
    a.tick(10);
    job.request();
    job.request();
    assert.equal(a.tick(10, 0, true), undefined);
    assert.equal(calls, 1);
    a.tick(10);
    assert.equal(calls, 2);
    a.scheduler.invalidate();
    job.dispose();
    job.request();
    assert.equal(a.tick(100), undefined);
    assert.equal(calls, 2);
});

test('active fades continue through motion, but no new tiers start before settling', () => {
    const { scheduler, camera, tick } = createScene();
    const steps: string[] = [];
    const job = scheduler.subscribe({
        kind: 'model',
        update(_frame, _delta, _matrices, pass) {
            if (pass.advancing) {
                assert.equal(pass.admit(), false);
                steps.push('advance');
                return steps.length < 3;
            }
            assert.ok(pass.admit());
            steps.push('start');
            return true;
        },
    });
    assert.equal(tick(16), 0);
    camera.version++;
    assert.equal(tick(16), 0);
    camera.version++;
    assert.equal(tick(16), 120);
    assert.deepEqual(steps, ['start', 'advance', 'advance']);
    assert.equal(tick(120), 0);
    assert.deepEqual(steps, ['start', 'advance', 'advance', 'start']);
    job.dispose();
    assert.equal(tick(10), undefined);
});

test('frame pressure limits new instance transitions and queued jobs progress in order', () => {
    const { scheduler, tick } = createScene();
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
        scheduler.subscribe({
            kind: 'instances',
            update(_camera, _delta, _matrices, pass) {
                if (pass.admit()) seen.push(i);
                return false;
            },
        });
    }
    assert.equal(tick(17, 26), 0);
    assert.deepEqual(seen, [0]);
    assert.equal(tick(17, 10), 0);
    assert.deepEqual(seen, [0, 1, 2, 3, 4]);
    assert.equal(tick(17, 10), undefined);
    assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.equal(tick(300), undefined);
    assert.equal(seen.length, 8);
});

test('time slices share matrix updates inside one frame and discard them on the next', () => {
    const { scheduler, tick, spend } = createScene();
    const sets: Set<Object3D>[] = [];
    for (let i = 0; i < 3; i++)
        scheduler.subscribe({
            kind: 'model',
            update(_camera, _delta, matrices) {
                sets.push(matrices);
                spend(1.1);
                return false;
            },
        });
    assert.equal(tick(16), 0);
    assert.equal(sets.length, 2);
    assert.equal(sets[0], sets[1]);
    assert.equal(tick(16), undefined);
    assert.notEqual(sets[1], sets[2]);
    // An ordinary delivered frame can recheck moving actors at a fixed camera.
    assert.equal(tick(150), 0);
    assert.equal(sets.length, 5);
});

test('sustained motion admits bounded work without losing the final camera', () => {
    const { scheduler, camera, tick } = createScene();
    const seen: number[] = [];
    for (let i = 0; i < 4; i++)
        scheduler.subscribe({
            kind: 'instances',
            update(frame, _delta, _matrices, pass) {
                if (pass.admit()) seen.push(frame.version);
                return false;
            },
        });
    tick(16);
    seen.length = 0;
    for (let i = 1; i <= 16; i++) {
        camera.version = i;
        tick(100);
    }
    assert.deepEqual(seen, [13, 15]);
    assert.equal(tick(120), undefined);
    assert.deepEqual(seen.slice(-4), [16, 16, 16, 16]);
});

test('instanced shadow work coalesces through active fades with a hard limit on deferral', () => {
    const { scheduler, tick } = createScene();
    assert.equal(scheduler.batchingProps(0, 0), false);
    const job = scheduler.subscribe({
        kind: 'instances',
        update(_camera, _delta, _matrices, pass) {
            if (!pass.advancing) assert.ok(pass.admit());
            return true;
        },
    });
    tick(10);
    assert.equal(scheduler.batchingProps(10, 10), true);
    tick(440);
    assert.equal(scheduler.batchingProps(451, 10), true);
    assert.equal(scheduler.batchingProps(460, 10), false);
    job.dispose();
    assert.equal(scheduler.batchingProps(530, 460), false);
});

test('direct caster swaps join the prop shadow batch even without instanced fades', () => {
    let now = 0;
    let changes = 0;
    const scheduler = new ModelLodScheduler(
        () => now,
        () => changes++,
    );
    scheduler.commitShadowCaster();
    now = 50;
    scheduler.commitShadowCaster();
    assert.equal(changes, 2);
    assert.ok(scheduler.batchingProps(100, 0));
    assert.equal(scheduler.batchingProps(130, 0), false);
    now = 449;
    scheduler.commitShadowCaster();
    assert.equal(scheduler.batchingProps(450, 0), false);
});

test('bed shadows can wait for camera quiet, queued views and the last transition', () => {
    const { scheduler, camera, tick } = createScene();
    let fade = false;
    assert.equal(scheduler.settling, false);
    const job = scheduler.subscribe({
        kind: 'instances',
        update() {
            return fade;
        },
    });
    assert.ok(scheduler.settling);
    tick(16);
    assert.equal(scheduler.settling, false);
    camera.version++;
    tick(16, 0, true);
    assert.ok(scheduler.settling);
    fade = true;
    tick(120);
    assert.ok(scheduler.settling);
    fade = false;
    tick(16);
    assert.equal(scheduler.settling, false);
    camera.version++;
    tick(16);
    job.dispose();
    assert.equal(scheduler.settling, false);
});
