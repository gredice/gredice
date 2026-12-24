import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { act, createElement, useEffect, useState } from 'react';
import { createFakeWebGlRenderer } from '../../scene/fakeWebGlRenderer.fixture';
import { openHidablePage } from '../../scene/hidablePage.fixture';
import { getSceneRootRuntime } from '../../scene/sceneRootRuntime';
import { BounceGroup } from './BounceGroup';

function Basket({ onOpen }: { onOpen: (harvest: () => void) => void }) {
    const [playKey, setPlayKey] = useState(0);
    useEffect(() => onOpen(() => setPlayKey(1)), [onOpen]);

    return createElement(BounceGroup, {
        kind: 'drop',
        name: 'Basket',
        playKey,
    });
}

/** A garden in which a harvest basket drops in, and the frames it runs on. */
async function openBasketPage(t: TestContext) {
    const { cancelAnimationFrame, requestAnimationFrame } = globalThis;
    let pending: FrameRequestCallback | null = null;
    let time = 0;
    globalThis.requestAnimationFrame = (callback) => {
        pending = callback;
        return 1;
    };
    globalThis.cancelAnimationFrame = () => {
        pending = null;
    };
    t.after(() => {
        globalThis.requestAnimationFrame = requestAnimationFrame;
        globalThis.cancelAnimationFrame = cancelAnimationFrame;
    });
    let harvest = () => {};
    const onOpen = (play: () => void) => {
        harvest = play;
    };
    const page = await openHidablePage(
        t,
        createFakeWebGlRenderer().renderer,
        createElement(Basket, { onOpen }),
    );
    const runtime = getSceneRootRuntime(page.store);
    t.after(runtime.connect());
    runtime.setVisible(true);
    await act(async () => harvest());
    return {
        ...page,
        /** Draws some frames and returns how high the basket was at most. */
        async draw(frames: number) {
            let highest = 0;
            for (let frame = 0; frame < frames; frame++) {
                const callback = pending;
                pending = null;
                time += 16;
                callback?.(time);
                // The bounce waits for its springs before each next move.
                await new Promise((resolve) => setImmediate(resolve));
                highest = Math.max(
                    highest,
                    page.scene.getObjectByName('Basket')?.position.y ?? 0,
                );
            }
            return highest;
        },
    };
}

test('a basket that has dropped in stays put when the player comes back', async (t) => {
    const page = await openBasketPage(t);
    assert.ok((await page.draw(120)) > 0.1);
    assert.equal(await page.draw(1), 0);

    await page.hide();
    await page.show();
    assert.equal(await page.draw(120), 0);
});

test('a drop that the player left in the middle starts over', async (t) => {
    const page = await openBasketPage(t);
    await page.draw(3);

    await page.hide();
    await page.show();
    assert.ok((await page.draw(120)) > 0.1);
    assert.equal(await page.draw(1), 0);
});
