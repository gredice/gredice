import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSceneElapsedTimeReaders } from './sceneElapsedTime';

test('semantic scene time advances through idle/hidden periods without animation frames', () => {
    let now = 1234;
    const { readElapsedTimeSeconds: read } = createSceneElapsedTimeReaders(
        () => now,
        () => undefined,
    );
    assert.equal(read(), 0);
    now += 90_000;
    assert.equal(read(), 90);
    now += 360_000;
    assert.equal(read(), 450);
});

test('the wall clock keeps advancing while semantic scene time is frozen', () => {
    let now = 1000;
    let fixed: number | undefined = 0;
    const { readElapsedTimeSeconds, readWallClockSeconds } =
        createSceneElapsedTimeReaders(
            () => now,
            () => fixed,
        );
    now += 90_000;
    assert.equal(readElapsedTimeSeconds(), 0);
    assert.equal(readWallClockSeconds(), 90);
    fixed = 128.25;
    assert.equal(readElapsedTimeSeconds(), 128.25);
    assert.equal(readWallClockSeconds(), 90);
    fixed = undefined;
    assert.equal(readElapsedTimeSeconds(), 90);
});
