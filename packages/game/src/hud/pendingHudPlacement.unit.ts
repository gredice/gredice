import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState } from '../useGameState';
import {
    createPendingHudPlacementStore,
    getPendingHudPlacementSavedRotation,
    getPendingHudPlacementStore,
    getPendingHudPurchaseScope,
} from './pendingHudPlacement';

const gameOptions = { appBaseUrl: '', freezeTime: null, isMock: true };

test('turns from the block default and keeps an explicit zero on confirmation', () => {
    const store = createPendingHudPlacementStore();
    store
        .getState()
        .begin({ blockName: 'LemonadeStand', cell: { x: 0, z: 0 } });
    assert.equal(store.getState().placement?.rotation, 2);
    store.getState().rotate('right');
    store.getState().rotate('right');
    assert.equal(store.getState().take()?.rotation, 0);
});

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

const command = {
    blockName: 'Tree',
    expectedExistingBlocks: [],
    operationId: 'purchase-1',
    position: { x: 1, y: 2 },
    rotation: -1,
};

test('clearing a purchase removes the key from memory and session storage', (t) => {
    const scope = getPendingHudPurchaseScope(10, 'clear-account', null);
    assert.ok(scope);
    const key = `gredice.hud-purchase.v1:${scope.key}`;
    t.after(() => sessionStorage.removeItem(key));
    const store = createPendingHudPlacementStore();

    store.getState().savePurchase(scope, { command, status: 'sending' });
    assert.ok(sessionStorage.getItem(key));
    store.getState().savePurchase(scope, undefined);

    assert.equal(Object.hasOwn(store.getState().purchases, scope.key), false);
    assert.equal(sessionStorage.getItem(key), null);
    assert.equal(store.getState().restorePurchase(scope), undefined);
});

test('same-tab recovery expires 24 hours after the latest attempt', (t) => {
    const scope = getPendingHudPurchaseScope(10, 'expiry-account', null);
    assert.ok(scope);
    const key = `gredice.hud-purchase.v1:${scope.key}`;
    t.after(() => sessionStorage.removeItem(key));
    let now = 1_800_000_000_000;
    t.mock.method(Date, 'now', () => now);
    const hour = 60 * 60 * 1000;
    sessionStorage.setItem(key, JSON.stringify(command));

    const store = createPendingHudPlacementStore();
    assert.deepEqual(store.getState().restorePurchase(scope)?.command, command);
    now += 23 * hour;
    store.getState().savePurchase(scope, { command, status: 'sending' });
    store.getState().savePurchase(scope, { command, status: 'unconfirmed' });

    now += 23 * hour;
    store.getState().prunePurchases();
    assert.deepEqual(
        createPendingHudPlacementStore().getState().restorePurchase(scope)
            ?.command,
        command,
    );

    now += hour;
    store.getState().prunePurchases();
    assert.equal(Object.hasOwn(store.getState().purchases, scope.key), false);
    assert.equal(sessionStorage.getItem(key), null);
});

test('pruning keeps a purchase in flight and its stored copy past 24 hours', (t) => {
    const scope = getPendingHudPurchaseScope(11, 'in-flight-account', null);
    assert.ok(scope);
    const key = `gredice.hud-purchase.v1:${scope.key}`;
    t.after(() => sessionStorage.removeItem(key));
    let now = 1_800_000_000_000;
    t.mock.method(Date, 'now', () => now);
    const store = createPendingHudPlacementStore();

    store.getState().savePurchase(scope, { command, status: 'sending' });
    now += 25 * 60 * 60 * 1000;
    store.getState().prunePurchases();

    assert.equal(store.getState().purchases[scope.key]?.status, 'sending');
    assert.ok(sessionStorage.getItem(key));
});

test('pruning never drops an unexpired purchase, whatever gardens are loaded', (t) => {
    const scopes = [
        getPendingHudPurchaseScope(1, 'account', null),
        getPendingHudPurchaseScope(2, 'account', null),
        getPendingHudPurchaseScope(1, undefined, 'account'),
    ];
    const store = createPendingHudPlacementStore();
    t.after(() => {
        for (const scope of scopes) {
            if (scope) {
                store.getState().savePurchase(scope, undefined);
            }
        }
    });
    for (const scope of scopes) {
        assert.ok(scope);
        store
            .getState()
            .savePurchase(scope, { command, status: 'unconfirmed' });
    }

    store.getState().prunePurchases();

    const reloaded = createPendingHudPlacementStore().getState();
    for (const scope of scopes) {
        assert.ok(scope);
        assert.deepEqual(
            store.getState().purchases[scope.key]?.command,
            command,
        );
        if (scope.persistent) {
            assert.deepEqual(reloaded.restorePurchase(scope)?.command, command);
        }
    }
});
