import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { type TestContext } from 'node:test';
import {
    MutationObserver,
    QueryClient,
    QueryClientProvider,
} from '@tanstack/react-query';
import { createElement, type EffectCallback } from 'react';
import { renderToString } from 'react-dom/server';
import { currentGardenKeys } from '../hooks/useCurrentGarden';
import { createHudDragSession } from '../hud/hudDragSession';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { createGameState, GameStateContext } from '../useGameState';
import type { HudPlacementGridPosition } from './hudPlacement';

const pointer = { clientX: 10, clientY: 20, pointerId: 1 };
const drag = {
    ...pointer,
    blockName: 'Block_Stone',
    pointerType: 'mouse',
    variant: 3,
};
const gridPosition = { x: 4, z: -2 };
const effects: EffectCallback[] = [];
let useHudPlacementPreview: typeof import('./useHudPlacementPreview').useHudPlacementPreview;

export function captureEffect(effect: EffectCallback) {
    effects.push(effect);
}

async function loadPlacementHook() {
    // Render with the real store and query hooks. Capture only the scene effect
    // so the test can control when it runs after the render.
    const hookUrl = import.meta.resolve('./useHudPlacementPreview.ts');
    const reactUrl = import.meta.resolve('react');
    const captureModule = `
        export { useMemo } from ${JSON.stringify(reactUrl)};
        export { captureEffect as useEffect } from ${JSON.stringify(import.meta.url)};
    `;
    const loader = registerHooks({
        resolve(specifier, context, nextResolve) {
            if (specifier === 'react' && context.parentURL === hookUrl) {
                return {
                    url: `data:text/javascript,${encodeURIComponent(captureModule)}`,
                    shortCircuit: true,
                };
            }
            return nextResolve(specifier, context);
        },
    });
    try {
        return await import('./useHudPlacementPreview');
    } finally {
        loader.deregister();
    }
}

test.before(async () => {
    ({ useHudPlacementPreview } = await loadPlacementHook());
});

function Preview({ position }: { position: HudPlacementGridPosition | null }) {
    useHudPlacementPreview(position);
    return null;
}

function setup(t: TestContext) {
    const store = createGameState({
        appBaseUrl: '',
        freezeTime: null,
        isMock: true,
    });
    const queryClient = new QueryClient({
        defaultOptions: { queries: { enabled: false } },
    });
    const { mockGardenProfile, winterMode } = store.getState();
    queryClient.setQueryData(['blocks', 'local'], getLocalSandboxBlockData());
    queryClient.setQueryData(
        currentGardenKeys(winterMode, null, mockGardenProfile),
        {
            id: 1,
            isSandbox: true,
            stacks: [],
        },
    );
    const place = t.mock.method(
        MutationObserver.prototype,
        'mutate',
        (_variables: unknown) => Promise.resolve(),
    );
    t.after(() => {
        store.getState().audio.dispose();
        queryClient.clear();
    });

    function captureDropEffect(
        position: HudPlacementGridPosition | null = gridPosition,
    ) {
        effects.length = 0;
        // Zustand uses getInitialState for SSR reads. Snapshot the store at
        // render time, while leaving getState live for the captured effect.
        renderToString(
            createElement(
                GameStateContext.Provider,
                { value: { ...store, getInitialState: store.getState } },
                createElement(
                    QueryClientProvider,
                    { client: queryClient },
                    createElement(Preview, { position }),
                ),
            ),
        );
        assert.equal(effects.length, 1);
        return effects[0];
    }

    const session = createHudDragSession(store);
    session.begin(drag);
    return { captureDropEffect, place, session, store };
}

test('a late drop effect preserves a newer active drag with the same pointer id', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);
    const drop = captureDropEffect();

    createHudDragSession(store).begin({ ...drag, blockName: 'Block_Grass' });
    const newerDrag = store.getState().hudPlacementDrag;
    drop();

    assert.equal(place.mock.callCount(), 0);
    assert.equal(store.getState().hudPlacementDrag, newerDrag);
});

test('a late effect preserves a newer pending drop with the same sequence', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);
    const drop = captureDropEffect();

    const newerSession = createHudDragSession(store);
    newerSession.begin(drag);
    assert.equal(newerSession.drop(pointer), true);
    const newerDrag = store.getState().hudPlacementDrag;
    assert.equal(newerDrag?.dropRequest?.sequence, 1);
    drop();

    assert.equal(place.mock.callCount(), 0);
    assert.equal(store.getState().hudPlacementDrag, newerDrag);
});

test('running a drop effect twice places the block once', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);
    const drop = captureDropEffect();

    drop();
    drop();

    assert.equal(place.mock.callCount(), 1);
    assert.equal(store.getState().hudPlacementDrag, null);
});

test('a single drop places the captured block and variant at the preview position', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);

    captureDropEffect()();

    assert.equal(place.mock.callCount(), 1);
    assert.deepEqual(place.mock.calls[0].arguments[0], {
        blockName: drag.blockName,
        position: { x: gridPosition.x, y: gridPosition.z },
        variant: drag.variant,
    });
    assert.equal(store.getState().hudPlacementDrag, null);
});

test('canceling the drag prevents a drop request and placement', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    const preview = captureDropEffect();

    session.cancel();
    assert.equal(session.drop(pointer), false);
    preview();

    assert.equal(place.mock.callCount(), 0);
    assert.equal(store.getState().hudPlacementDrag, null);
});

test('clearing a pending drop prevents its captured effect from placing', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);
    const drop = captureDropEffect();

    store.getState().clearHudPlacementDrag();
    drop();

    assert.equal(place.mock.callCount(), 0);
    assert.equal(store.getState().hudPlacementDrag, null);
});

test('a drop without a preview position clears the request without placing', (t) => {
    const { captureDropEffect, place, session, store } = setup(t);
    assert.equal(session.drop(pointer), true);

    captureDropEffect(null)();

    assert.equal(place.mock.callCount(), 0);
    assert.equal(store.getState().hudPlacementDrag, null);
});
