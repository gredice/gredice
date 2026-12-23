import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GardenInitialReveal } from './gardenInitialReveal';

const rendered = {
    prerequisitesReady: true,
    rendered: true,
    shadowsCurrent: true,
};
const loadedModels = { resident: 1, total: 1 };

test('only an unmasked frame after the initial assets and input are ready can reveal', () => {
    const reveal = new GardenInitialReveal();
    const loaded = reveal.addPending();
    reveal.setRequiredModels(loadedModels, 0);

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

test('a frame that holds back every object still leads to the reveal', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredModels(loadedModels, 0);
    reveal.maskShaderFrame();
    assert.equal(reveal.frame({ ...rendered, nonempty: false }), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});

test('a late suspension invalidates a frame awaiting confirmation', () => {
    const reveal = new GardenInitialReveal();
    assert.equal(reveal.frame(rendered), null);
    reveal.setRequiredModels(loadedModels, 0);
    assert.equal(reveal.frame(rendered), 'confirm');

    const loaded = reveal.addPending();
    loaded();
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});

test('slow models and mounted details keep the cover until both settle', () => {
    const reveal = new GardenInitialReveal();
    const draws: string[] = [];
    const unsubscribe = reveal.onAssetsSettled(() => draws.push('draw'));
    const finishDetail = reveal.addPending();
    reveal.setRequiredModels({ resident: 0, total: 2 }, 1);

    assert.equal(reveal.frame(rendered), null);
    finishDetail();
    assert.deepEqual(draws, []);
    assert.equal(reveal.frame(rendered), null);
    reveal.setRequiredModels({ resident: 1, total: 2 }, 1);
    assert.deepEqual(draws, ['draw']);
    assert.equal(reveal.getModelProgress(), 1);
    assert.equal(
        reveal.frame({ ...rendered, prerequisitesReady: false }),
        null,
    );
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(
        reveal.frame({ ...rendered, shadowsCurrent: false }),
        'confirm',
    );
    assert.equal(reveal.frame(rendered), 'degraded');
    unsubscribe();
});

test('the last scheduled detail requests a frame on a stationary canvas', () => {
    const reveal = new GardenInitialReveal();
    const draws: string[] = [];
    const unsubscribe = reveal.onAssetsSettled(() => draws.push('draw'));
    const finishDetail = reveal.addPending();
    reveal.setRequiredModels(loadedModels, 0);
    assert.deepEqual(draws, []);
    finishDetail();
    assert.deepEqual(draws, ['draw']);
    unsubscribe();
    const finishLater = reveal.addPending();
    finishLater();
    assert.deepEqual(draws, ['draw']);
});

test('a scene with only failed models can confirm its empty fallback', () => {
    const reveal = new GardenInitialReveal();
    const frame = { ...rendered, nonempty: false };
    reveal.setRequiredModels({ resident: 0, total: 2 }, 1);
    assert.equal(reveal.frame(frame), null);
    reveal.setRequiredModels({ resident: 0, total: 2 }, 2);
    assert.equal(reveal.frame({ ...frame, rendered: false }), null);
    assert.equal(reveal.frame(frame), 'confirm');
    assert.equal(reveal.frame(frame), 'degraded');
});

test('a failed asset or a late completion belongs to its own garden attempt', () => {
    const old = new GardenInitialReveal();
    const finishOldAsset = old.addPending();
    const current = new GardenInitialReveal();
    const finishCurrentAsset = current.addPending();
    old.assetUnavailable();
    old.setRequiredModels(loadedModels, 0);
    finishOldAsset();

    assert.equal(old.frame(rendered), 'confirm');
    assert.equal(old.frame(rendered), 'degraded');
    assert.equal(current.frame(rendered), null);
    finishCurrentAsset();
    assert.equal(current.frame(rendered), null);
    current.setRequiredModels(loadedModels, 0);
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

    current.setRequiredModels({ resident: 2, total: 5 }, 0);
    current.setRequiredModels({ resident: 1, total: 5 }, 0);
    previous.setRequiredModels(loadedModels, 0);
    current.setRequiredModels(loadedModels, 0);
    assert.deepEqual(observations, [0.4, 1]);
    assert.equal(current.frame(rendered), 'confirm');
    assert.equal(current.frame(rendered), 'ready');
    unsubscribe();
});

const covered = { ...rendered, prerequisitesReady: false, nonempty: true };

test('only an unmasked, nonempty covered draw can pre-arm a reused canvas', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredModels(loadedModels, 0);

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

    reveal.setRequiredModels(loadedModels, 0);
    reveal.setRequiredModels({ resident: 0, total: 1 }, 0);
    reveal.setRequiredModels(loadedModels, 0);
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
    reveal.setRequiredModels(loadedModels, 0);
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
    assert.equal(
        reveal.frame({ ...rendered, shadowsCurrent: false }),
        'confirm',
    );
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
    reveal.setRequiredModels(loadedModels, 0);
    assert.equal(reveal.frame(covered), null);
    assert.equal(reveal.prepareConfirmationFrame(rendered), true);
    assert.equal(reveal.frame({ ...covered, shadowsCurrent: true }), null);
    assert.equal(reveal.needsFullFrame, false);
    assert.equal(reveal.requiresCurrentShadows, false);
    assert.equal(reveal.prepareConfirmationFrame(rendered), false);
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});

test('the first garden also requires a current shadow frame and committed geometry', () => {
    const reveal = new GardenInitialReveal();
    reveal.setRequiredModels(loadedModels, 0);
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.requiresCurrentShadows, true);
    assert.equal(
        reveal.frame({ ...rendered, shadowsCurrent: false }),
        'confirm',
    );
    assert.equal(
        reveal.frame({ ...rendered, prerequisitesReady: false }),
        null,
    );
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame({ ...rendered, nonempty: false }), null);
    assert.equal(reveal.frame(rendered), 'confirm');
    assert.equal(reveal.frame(rendered), 'ready');
});
