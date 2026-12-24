import type { TestContext } from 'node:test';
import { createRoot } from '@react-three/fiber/legacy';
import { Activity, act, createElement, type ReactNode } from 'react';
import type { WebGLRenderer } from 'three';

/**
 * A scene on a page that can be hidden and shown again, as Next.js does with
 * a page the player leaves. Frames only run when a test asks for one.
 */
export async function openHidablePage(
    t: TestContext,
    renderer: WebGLRenderer,
    children: ReactNode,
) {
    // Fiber only needs an event target with this headless renderer.
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    await root.configure({
        dpr: 1,
        frameloop: 'never',
        gl: renderer,
        size: { height: 1, left: 0, top: 0, width: 1 },
    });
    const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    const close = () => act(async () => root.unmount());
    t.after(async () => {
        await close();
        if (previous === undefined)
            Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        else Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
    });

    const render = (mode: 'hidden' | 'visible') =>
        act(async () =>
            root.render(createElement(Activity, { children, mode })),
        );
    const store = await render('visible');
    let time = 0;
    return {
        close,
        drawFrame() {
            time += 16;
            store.getState().advance(time);
        },
        hide: () => render('hidden'),
        scene: store.getState().scene,
        show: () => render('visible'),
        store,
    };
}
