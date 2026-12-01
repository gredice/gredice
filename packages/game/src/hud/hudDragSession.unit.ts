import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState } from '../useGameState';
import { createHudDragSession } from './hudDragSession';

const gameOptions = { appBaseUrl: '', freezeTime: null, isMock: true };
const pointer = { clientX: 10, clientY: 20, pointerId: 1 };
const movedPointer = { ...pointer, clientX: 30, clientY: 40 };

test('a stale socket cannot update, drop or cancel a drag with a reused pointer id', () => {
    const store = createGameState(gameOptions);
    const first = createHudDragSession(store);
    const second = createHudDragSession(store);

    try {
        first.begin({
            ...pointer,
            blockName: 'Block_Stone',
            pointerType: 'mouse',
        });
        second.begin({
            ...pointer,
            blockName: 'Block_Grass',
            pointerType: 'mouse',
        });
        const activeDrag = store.getState().hudPlacementDrag;

        assert.equal(first.update(movedPointer), false);
        assert.equal(store.getState().hudPlacementDrag, activeDrag);
        assert.equal(first.drop(movedPointer), false);
        assert.equal(store.getState().hudPlacementDrag, activeDrag);
        first.cancel();
        assert.equal(store.getState().hudPlacementDrag, activeDrag);

        assert.equal(second.update(movedPointer), true);
        assert.equal(store.getState().hudPlacementDrag?.clientX, 30);
        assert.equal(second.drop(movedPointer), true);
        const droppedDrag = store.getState().hudPlacementDrag;
        assert.equal(droppedDrag?.blockName, 'Block_Grass');
        assert.deepEqual(droppedDrag?.dropRequest, {
            clientX: 30,
            clientY: 40,
            sequence: 1,
        });
        assert.equal(second.update(pointer), false);
        second.cancel();
        assert.equal(store.getState().hudPlacementDrag, droppedDrag);
    } finally {
        store.getState().audio.dispose();
    }
});

test('canceling a HUD drag is scoped to its game store and preserves requested drops', () => {
    const firstStore = createGameState(gameOptions);
    const secondStore = createGameState(gameOptions);
    const first = createHudDragSession(firstStore);
    const second = createHudDragSession(secondStore);
    const drag = { ...pointer, blockName: 'Block_Stone', pointerType: 'mouse' };

    try {
        first.begin(drag);
        second.begin(drag);

        first.cancel();
        assert.equal(firstStore.getState().hudPlacementDrag, null);
        assert.equal(first.update(movedPointer), false);
        assert.equal(
            secondStore.getState().hudPlacementDrag?.blockName,
            drag.blockName,
        );

        secondStore.getState().requestHudPlacementDrop(pointer);
        const droppedDrag = secondStore.getState().hudPlacementDrag;
        second.cancel();
        assert.equal(droppedDrag?.dropRequest?.sequence, 1);
        assert.equal(secondStore.getState().hudPlacementDrag, droppedDrag);
        assert.equal(second.update(movedPointer), false);
    } finally {
        firstStore.getState().audio.dispose();
        secondStore.getState().audio.dispose();
    }
});
