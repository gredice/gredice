import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GardenInitialReveal } from './gardenInitialReveal';

const rendered = { prerequisitesReady: true, rendered: true };

test('only an unmasked frame after the initial assets and input are ready can reveal', () => {
    const reveal = new GardenInitialReveal();
    const loaded = reveal.addPending();
    reveal.setRequiredAssetsReady(true);

    assert.equal(reveal.frame(rendered), null);
    loaded();
    assert.equal(
        reveal.frame({ ...rendered, prerequisitesReady: false }),
        null,
    );
    reveal.maskShaderFrame();
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.needsFullFrame, true);
    reveal.maskShaderFrame();
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
    assert.equal(reveal.frame(rendered), null);
});

test('a late suspension invalidates a frame awaiting confirmation', () => {
    const reveal = new GardenInitialReveal();
    assert.equal(reveal.frame(rendered), null);
    reveal.setRequiredAssetsReady(true);
    assert.equal(reveal.frame(rendered), 'confirm');

    const loaded = reveal.addPending();
    loaded();
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});

test('the deadline releases a partial scene after a valid draw', () => {
    const reveal = new GardenInitialReveal();
    reveal.addPending();
    reveal.expire();

    assert.equal(reveal.frame({ ...rendered, rendered: false }), null);
    assert.equal(
        reveal.frame({ ...rendered, prerequisitesReady: false }),
        'degraded',
    );
});

test('a failed asset or a late completion belongs to its own garden attempt', () => {
    const old = new GardenInitialReveal();
    const finishOldAsset = old.addPending();
    const current = new GardenInitialReveal();
    const finishCurrentAsset = current.addPending();
    old.assetUnavailable();
    old.expire();
    finishOldAsset();

    assert.equal(old.frame(rendered), 'degraded');
    assert.equal(current.frame(rendered), null);
    finishCurrentAsset();
    assert.equal(current.frame(rendered), null);
    current.setRequiredAssetsReady(true);
    assert.equal(current.frame(rendered), 'confirm');
    assert.equal(current.frame(rendered), 'ready');
});

test('loading progress follows only the active reveal and never retreats within it', () => {
    const previous = new GardenInitialReveal();
    const current = new GardenInitialReveal();
    const observations: number[] = [];
    const unsubscribe = current.subscribeToLoadingProgress(() => {
        observations.push(current.getModelProgress());
    });

    current.setRequiredAssetsReady(false, 0.4);
    current.setRequiredAssetsReady(false, 0.2);
    previous.setRequiredAssetsReady(true);
    current.setRequiredAssetsReady(true);
    assert.deepEqual(observations, [0.4, 1]);
    assert.equal(current.frame(rendered), 'confirm');
    assert.equal(current.frame(rendered), 'ready');
    unsubscribe();
});
