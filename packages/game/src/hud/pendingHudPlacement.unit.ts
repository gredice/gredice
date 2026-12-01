import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState } from '../useGameState';
import {
    createPendingHudPlacementStore,
    getPendingHudPlacementSavedRotation,
    getPendingHudPlacementStore,
} from './pendingHudPlacement';

const gameOptions = { appBaseUrl: '', freezeTime: null, isMock: true };

test('a tapped item waits at its cell, facing 0, until it is moved or turned', () => {
    const store = createPendingHudPlacementStore();

    store.getState().begin({
        blockName: 'Block_Stone',
        cell: { x: 2, z: -1 },
    });
    const started = store.getState().placement;
    assert.equal(started?.blockName, 'Block_Stone');
    assert.deepEqual(started?.cell, { x: 2, z: -1 });
    assert.equal(started?.rotation, 0);
    assert.equal(started?.dragging, false);

    store.getState().moveTo({ x: 3, z: 4 });
    store.getState().rotate('left');
    store.getState().rotate('left');
    store.getState().rotate('right');
    assert.deepEqual(store.getState().placement?.cell, { x: 3, z: 4 });
    assert.equal(store.getState().placement?.rotation, 1);
});

test('moving to the same cell or stopping a drag that never started changes nothing', () => {
    const store = createPendingHudPlacementStore();
    store.getState().begin({ blockName: 'Tree', cell: { x: 0, z: 0 } });
    const placement = store.getState().placement;

    store.getState().moveTo({ x: 0, z: 0 });
    store.getState().setDragging(false);
    assert.equal(store.getState().placement, placement);

    store.getState().setDragging(true);
    assert.equal(store.getState().placement?.dragging, true);
});

test('cancelling drops the item and runs its cancel handler once', () => {
    const store = createPendingHudPlacementStore();
    let cancelled = 0;
    store.getState().begin({
        blockName: 'Tree',
        cell: { x: 0, z: 0 },
        onCancel: () => {
            cancelled += 1;
        },
    });

    store.getState().cancel();
    store.getState().cancel();
    assert.equal(store.getState().placement, null);
    assert.equal(cancelled, 1);
});

test('a submitted placement freezes the preview until the purchase finishes', () => {
    const store = createPendingHudPlacementStore();
    const pending = store.getState();
    pending.begin({ blockName: 'Tree', cell: { x: 0, z: 0 } });
    pending.setDragging(true);
    pending.rotate('left');
    pending.setConfirming(true);

    pending.moveTo({ x: 3, z: 4 });
    pending.rotate('right');
    pending.setDragging(true);
    const confirming = store.getState().placement;
    assert.deepEqual(confirming?.cell, { x: 0, z: 0 });
    assert.equal(confirming?.rotation, 1);
    assert.equal(confirming?.dragging, false);

    pending.setConfirming(false);
    pending.moveTo({ x: 3, z: 4 });
    assert.deepEqual(store.getState().placement?.cell, { x: 3, z: 4 });
});

test('taking the item for the purchase ends it without cancelling, once', () => {
    const store = createPendingHudPlacementStore();
    let cancelled = 0;
    store.getState().begin({
        blockName: 'Tree',
        cell: { x: 1, z: 1 },
        variant: 2,
        onCancel: () => {
            cancelled += 1;
        },
    });
    store.getState().rotate('right');

    const taken = store.getState().take();
    assert.equal(taken?.blockName, 'Tree');
    assert.equal(taken?.variant, 2);
    assert.equal(taken?.rotation, -1);
    assert.equal(store.getState().take(), null);
    store.getState().cancel();
    assert.equal(cancelled, 0);
});

test('a new item gets a new id', () => {
    const store = createPendingHudPlacementStore();
    store.getState().begin({ blockName: 'Tree', cell: { x: 0, z: 0 } });
    const firstId = store.getState().placement?.id;
    store.getState().cancel();
    store.getState().begin({ blockName: 'Tree', cell: { x: 0, z: 0 } });

    assert.notEqual(store.getState().placement?.id, firstId);
});

test('tap placement needs a mounted garden preview, and losing the last one drops the item', () => {
    const store = createPendingHudPlacementStore();
    let cancelled = 0;
    assert.equal(store.getState().previewSurfaces, 0);

    const releaseFirst = store.getState().registerPreviewSurface();
    const releaseSecond = store.getState().registerPreviewSurface();
    assert.equal(store.getState().previewSurfaces, 2);
    store.getState().begin({
        blockName: 'Tree',
        cell: { x: 0, z: 0 },
        onCancel: () => {
            cancelled += 1;
        },
    });

    releaseFirst();
    releaseFirst();
    assert.equal(store.getState().previewSurfaces, 1);
    assert.equal(store.getState().placement?.blockName, 'Tree');

    releaseSecond();
    assert.equal(store.getState().previewSurfaces, 0);
    assert.equal(store.getState().placement, null);
    assert.equal(cancelled, 1);
});

test('the saved rotation turns a new item the short way', () => {
    assert.equal(getPendingHudPlacementSavedRotation(0), 0);
    assert.equal(getPendingHudPlacementSavedRotation(1), 1);
    assert.equal(getPendingHudPlacementSavedRotation(2), 2);
    assert.equal(getPendingHudPlacementSavedRotation(3), -1);
    assert.equal(getPendingHudPlacementSavedRotation(-1), -1);
    assert.equal(getPendingHudPlacementSavedRotation(-2), 2);
    assert.equal(getPendingHudPlacementSavedRotation(-4), 0);
    assert.equal(Object.is(getPendingHudPlacementSavedRotation(-4), -0), false);
    assert.equal(getPendingHudPlacementSavedRotation(5), 1);
});

test('each game store owns its own pending placement', () => {
    const first = createGameState(gameOptions);
    const second = createGameState(gameOptions);

    assert.equal(
        getPendingHudPlacementStore(first),
        getPendingHudPlacementStore(first),
    );
    getPendingHudPlacementStore(first)
        .getState()
        .begin({ blockName: 'Tree', cell: { x: 0, z: 0 } });

    assert.equal(
        getPendingHudPlacementStore(second).getState().placement,
        null,
    );
    assert.equal(
        getPendingHudPlacementStore(first).getState().placement?.blockName,
        'Tree',
    );
});
