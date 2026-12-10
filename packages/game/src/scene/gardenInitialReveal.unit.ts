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

const covered = { ...rendered, prerequisitesReady: false, nonempty: true };

test('only an unmasked, nonempty covered draw can pre-arm a reused canvas', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredAssetsReady(true);

    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    assert.equal(reveal.frame({ ...covered, nonempty: false }), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    reveal.maskShaderFrame();
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);

    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(covered), false);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
    assert.equal(reveal.needsFullFrame, true);
    assert.equal(reveal.requiresCurrentShadows, true);
    assert.equal(reveal.frame({ ...rendered, shadowsCurrent: true }), 'ready');
    assert.equal(reveal.requiresCurrentShadows, false);
});

test('asset readiness and new suspensions invalidate the covered witness', () => {
    const reveal = new GardenInitialReveal();
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);

    reveal.setRequiredAssetsReady(true);
    reveal.setRequiredAssetsReady(false);
    reveal.setRequiredAssetsReady(true);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);

    assert.equal(reveal.frame(covered), null);
    const finish = reveal.addPending();
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    finish();
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
});

test('a pre-armed draw retries masked and missing or stale shadow witnesses', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredAssetsReady(true);
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
    reveal.recordShadowFrame(4);
    assert.equal(reveal.hasCurrentShadowFrame(4), true);
    assert.equal(reveal.hasCurrentShadowFrame(5), false);
    reveal.maskShaderFrame();
    assert.equal(
        reveal.frame({ ...rendered, shadowsCurrent: true }),
        'confirm',
    );

    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    assert.equal(reveal.hasCurrentShadowFrame(4), false);
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    reveal.recordShadowFrame(5);
    assert.equal(
        reveal.frame({
            ...rendered,
            shadowsCurrent: reveal.hasCurrentShadowFrame(5),
        }),
        'ready',
    );
});

test('conditions invalidated during a pre-armed draw return to ordinary confirmation', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredAssetsReady(true);
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
    assert.equal(reveal.frame({ ...covered, shadowsCurrent: true }), null);
    assert.equal(reveal.needsFullFrame, false);
    assert.equal(reveal.requiresCurrentShadows, false);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});

test('the existing deadline still degrades a pre-armed draw without current shadows', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredAssetsReady(true);
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
    assert.equal(reveal.frame(rendered), 'confirm');
    reveal.expire();
    assert.equal(reveal.requiresCurrentShadows, false);
    assert.equal(reveal.frame({ ...rendered, nonempty: false }), 'degraded');
});
