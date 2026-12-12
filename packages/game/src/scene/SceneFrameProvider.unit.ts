import assert from 'node:assert/strict';
import { it } from 'node:test';
import { useFrame } from '@react-three/fiber';
import { createRoot } from '@react-three/fiber/legacy';
import { act, createElement } from 'react';
import { SceneFrameProvider, useSceneFrame } from './SceneFrameProvider';

type RecordFrame = (name: string, frame: object) => void;

function Camera({ record }: { record: RecordFrame }) {
    useFrame((frame) => record('camera', frame), { priority: 1 });
    return null;
}

function Listener({ name, record }: { name: string; record: RecordFrame }) {
    useSceneFrame((frame) => record(name, frame));
    return null;
}

it('shares an ordered frame, updates callbacks in place and releases them on unmount', async (t) => {
    const calls: string[] = [];
    const frames: object[] = [];
    const record: RecordFrame = (name, frame) => {
        calls.push(name);
        frames.push(frame);
    };

    // Fiber only needs an event target with this headless renderer.
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    const gl = {
        render: () => undefined,
        setPixelRatio: () => undefined,
        setSize: () => undefined,
    };
    await root.configure({
        gl,
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        frameloop: 'never',
    });
    const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    t.after(async () => {
        await act(async () => root.unmount());
        if (previous === undefined)
            Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        else Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
    });

    async function render(name: string | null, time: number) {
        calls.length = frames.length = 0;
        const tree = createElement(
            SceneFrameProvider,
            null,
            name && createElement(Listener, { name, record }),
            createElement(Listener, { name: 'second', record }),
            createElement(Camera, { record }),
        );
        const store = await act(async () => root.render(tree));
        store.getState().advance(time);
    }
    await render('first', 10);
    assert.deepEqual(calls, ['camera', 'first', 'second']);
    assert.notEqual(frames[0], frames[1]);
    assert.equal(frames[1], frames[2]);
    await render('updated', 30);
    assert.deepEqual(calls, ['camera', 'updated', 'second']);
    await render(null, 50);
    assert.deepEqual(calls, ['camera', 'second']);

    calls.length = 0;
    const store = await act(async () =>
        root.render(createElement(Listener, { name: 'standalone', record })),
    );
    store.getState().advance(70);
    assert.deepEqual(calls, ['standalone']);
});
