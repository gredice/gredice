import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState } from '../useGameState';
import { getCameraSnapshots } from './cameraSnapshots';
import type { GameCameraSnapshot } from './GameCameraRigApi';

test('a camera pose reaches only the current game’s camera subscribers before drawing', (t) => {
    const options = {
        appBaseUrl: '',
        freezeTime: new Date('2026-01-01T12:00:00Z'),
        isMock: true,
    };
    const game = createGameState(options);
    const other = createGameState(options);
    t.after(() => {
        game.getState().audio.dispose();
        other.getState().audio.dispose();
    });

    const snapshots = getCameraSnapshots(game);
    const otherSnapshots = getCameraSnapshots(other);
    const seen: (GameCameraSnapshot | null)[] = [];
    const unsubscribe = snapshots.subscribe((pose) => seen.push(pose));
    t.after(game.subscribe(() => assert.fail('notified game selectors')));
    t.after(
        otherSnapshots.subscribe(() => assert.fail('notified another game')),
    );

    const pose: GameCameraSnapshot = {
        position: [1, 2, 3],
        target: [0, 0, 0],
        version: 1,
        zoom: 70,
    };
    assert.equal(snapshots.getState(), null);
    getCameraSnapshots(game).setState(pose, true);
    assert.equal(snapshots.getState(), pose);
    assert.equal(seen[0], pose);
    unsubscribe();
    snapshots.setState({ ...pose, version: 2, zoom: 90 }, true);
    assert.equal(seen.length, 1);
    assert.equal(otherSnapshots.getState(), null);
});
