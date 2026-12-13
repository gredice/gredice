import assert from 'node:assert/strict';
import test from 'node:test';
import { SceneGeometryUpdates } from './sceneGeometryUpdates';
import {
    consumeDeferredShadowRefresh,
    createDeferredShadowRefreshState,
    transitionDeferredShadowRefresh,
} from './shadowMapScheduling';

test('geometry leases distinguish committed results from cancellation and settle once', () => {
    const updates = new SceneGeometryUpdates();
    const commit = updates.begin();
    const cancel = updates.begin();
    assert.equal(updates.pendingCount, 2);
    assert.equal(commit(true), true);
    assert.equal(commit(true), false);
    assert.equal(commit(), false);
    assert.equal(updates.revision, 1);
    assert.equal(updates.pendingCount, 1);
    assert.equal(cancel(), true);
    assert.equal(cancel(true), false);
    assert.equal(updates.pendingCount, 0);
    assert.equal(updates.revision, 1);
});

test('pending geometry and revisions belong to their Canvas', () => {
    const first = new SceneGeometryUpdates();
    const second = new SceneGeometryUpdates();
    const finish = first.begin();
    assert.equal(second.pendingCount, 0);
    assert.equal(second.revision, 0);
    finish(true);
    assert.equal(first.revision, 1);
    assert.equal(second.revision, 0);
});

test('late geometry commits and cancelled work join one final placement shadow flush', () => {
    const updates = new SceneGeometryUpdates();
    const first = updates.begin();
    const second = updates.begin();
    const cancelled = updates.begin();
    let state = createDeferredShadowRefreshState(1);
    first(true);
    state = transitionDeferredShadowRefresh(state, {
        activePlacementCount: 0,
        geometryChanged: true,
    }).state;
    assert.equal(
        consumeDeferredShadowRefresh(state, updates.pendingCount).shouldRefresh,
        false,
    );
    cancelled();
    assert.equal(
        consumeDeferredShadowRefresh(state, updates.pendingCount).shouldRefresh,
        false,
    );
    second(true);
    state = transitionDeferredShadowRefresh(state, {
        activePlacementCount: 0,
        geometryChanged: true,
    }).state;
    const flush = consumeDeferredShadowRefresh(state, updates.pendingCount);
    assert.equal(flush.shouldRefresh, true);
    assert.equal(flush.placementFlush, true);
    assert.equal(
        consumeDeferredShadowRefresh(flush.state, updates.pendingCount)
            .shouldRefresh,
        false,
    );
});

test('synchronous shadow casters share the pending bed flush and cleanup still refreshes', () => {
    const updates = new SceneGeometryUpdates();
    const finish = updates.begin();
    let revision = updates.revision;
    let state = createDeferredShadowRefreshState();
    const tick = () => {
        const transition = transitionDeferredShadowRefresh(state, {
            activePlacementCount: 0,
            geometryChanged: revision !== updates.revision,
        });
        revision = updates.revision;
        const flush = consumeDeferredShadowRefresh(
            transition.state,
            updates.pendingCount,
        );
        state = flush.state;
        return flush.shouldRefresh;
    };

    updates.markCommitted();
    updates.markCommitted();
    assert.equal(tick(), false);
    assert.equal(updates.pendingCount, 1);
    // Even if the pending build was cancelled the proxies need one refresh.
    finish(false);
    assert.equal(tick(), true);
    assert.equal(tick(), false);
    updates.markCommitted();
    assert.equal(tick(), true);
    assert.equal(tick(), false);
});

test('only consecutive prop packet commits may share a deferred LOD shadow pass', () => {
    const updates = new SceneGeometryUpdates();
    assert.equal(updates.onlyPropsSince(0), false);
    const cancelled = updates.begin('prop');
    cancelled();
    assert.equal(updates.onlyPropsSince(0), false);
    const terrain = updates.begin();
    updates.begin('prop')(true);
    updates.begin('prop')(true);
    assert.ok(updates.onlyPropsSince(0));
    terrain(true);
    updates.begin('prop')(true);
    assert.equal(updates.onlyPropsSince(0), false);
    assert.ok(updates.onlyPropsSince(3));
    updates.markCommitted();
    assert.equal(updates.onlyPropsSince(3), false);
    assert.equal(updates.onlyPropsSince(5), false);
});

test('a bed camera can group soil props and plant proxies but never hide a terrain change', () => {
    const updates = new SceneGeometryUpdates();
    assert.equal(updates.onlyDetailSince(0), false);
    updates.begin('prop')(true);
    updates.markCommitted('plant');
    assert.equal(updates.onlyPropsSince(0), false);
    assert.ok(updates.onlyDetailSince(0));
    updates.begin()(true);
    updates.markCommitted('plant');
    updates.begin('prop')(true);
    assert.equal(updates.onlyDetailSince(0), false);
    assert.ok(updates.onlyDetailSince(3));
    assert.equal(updates.onlyPropsSince(3), false);
    assert.ok(updates.onlyPropsSince(4));
    assert.equal(updates.onlyDetailSince(5), false);
});

test('a tap alone is free and overlapping invalidations wait for the resting pose', () => {
    const clean = createDeferredShadowRefreshState();
    assert.equal(
        consumeDeferredShadowRefresh(clean, 0, true).shouldRefresh,
        false,
    );
    const change = transitionDeferredShadowRefresh(clean, {
        activePlacementCount: 0,
        forceDirty: true,
    });
    const waiting = consumeDeferredShadowRefresh(change.state, 0, true);
    assert.equal(waiting.shouldRefresh, false);
    assert.ok(waiting.state.dirty);
    const settled = consumeDeferredShadowRefresh(waiting.state);
    assert.ok(settled.shouldRefresh);
    assert.equal(settled.placementFlush, false);
    assert.equal(
        consumeDeferredShadowRefresh(settled.state).shouldRefresh,
        false,
    );
});
