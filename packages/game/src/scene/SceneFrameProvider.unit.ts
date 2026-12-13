import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { createPortal, type FrameState, useFrame } from '@react-three/fiber';
import { createRoot } from '@react-three/fiber/legacy';
import { act, createElement } from 'react';
import { PerspectiveCamera, Scene } from 'three';
import { SceneFrameProvider, useSceneFrame } from './SceneFrameProvider';
import { getSceneRootRuntime } from './sceneRootRuntime';
import { useSceneFrameJob } from './useSceneFrameJob';

type RecordFrame = (name: string, frame: object) => void;

function Camera({ record }: { record: RecordFrame }) {
    useFrame((frame) => record('camera', frame), { priority: 1 });
    return null;
}

function Listener({ name, record }: { name: string; record: RecordFrame }) {
    useSceneFrame((frame) => record(name, frame));
    return null;
}

async function setup(t: TestContext) {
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
    return root;
}

it('shares an ordered frame, updates callbacks in place and releases them on unmount', async (t) => {
    const calls: string[] = [];
    const frames: object[] = [];
    const record: RecordFrame = (name, frame) => {
        calls.push(name);
        frames.push(frame);
    };

    const root = await setup(t);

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

function Job({
    run,
    phase,
    priority,
}: {
    run: Parameters<typeof useSceneFrameJob>[0];
    phase?: 'finish';
    priority?: number;
}) {
    useSceneFrameJob(run, { phase, priority });
    return null;
}

it('shares the root snapshot across priorities, isolates portals and releases phase jobs', async (t) => {
    const root = await setup(t);
    const portal = new Scene();
    const ordinary: object[] = [];
    const seen: { name: string; frame: Readonly<FrameState> }[] = [];
    const render = (label: string) =>
        act(async () =>
            root.render(
                createElement(
                    SceneFrameProvider,
                    null,
                    createElement(Job, {
                        priority: 1,
                        run: (frame) => seen.push({ name: label, frame }),
                    }),
                    createElement(Job, {
                        phase: 'finish',
                        run: (frame) => seen.push({ name: 'finish', frame }),
                    }),
                    createElement(Listener, {
                        name: 'ordinary',
                        record: (_, frame) => ordinary.push(frame),
                    }),
                    createPortal(
                        createElement(Job, {
                            run: (frame) =>
                                seen.push({ name: 'portal', frame }),
                        }),
                        portal,
                    ),
                ),
            ),
        );
    const store = await render('first');
    store.getState().advance(12);
    assert.deepEqual(
        seen.map((s) => s.name),
        ['first', 'portal', 'finish'],
    );
    assert.equal(seen[0].frame.scene, store.getState().scene);
    assert.equal(seen[1].frame.scene, portal);
    assert.equal(ordinary.length, 1);
    assert.equal(ordinary[0], seen[0].frame);
    assert.equal(seen[0].frame, seen[2].frame);
    const first = seen[0].frame;
    seen.length = 0;
    await render('second');
    store.getState().advance(28);
    assert.deepEqual(
        seen.map((s) => s.name),
        ['second', 'portal', 'finish'],
    );
    assert.equal(ordinary.length, 2);
    assert.equal(ordinary[1], seen[0].frame);
    assert.notEqual(seen[0].frame, first);
    assert.equal(seen[0].frame.time, 28);
    assert.equal(first.time, 12);
    await act(async () => root.render(null));
    seen.length = 0;
    store.getState().advance(44);
    assert.equal(seen.length, 0);
});

it('observes a camera replaced earlier in the same frame and preserves frame timing', async (t) => {
    const root = await setup(t);
    const camera = new PerspectiveCamera();
    const seen: Readonly<FrameState>[] = [];
    const store = await act(async () =>
        root.render(
            createElement(
                SceneFrameProvider,
                null,
                createElement(Job, { run: (frame) => seen.push(frame) }),
                createElement(Job, {
                    priority: 1,
                    run: (frame) => {
                        seen.push(frame);
                        frame.set({ camera });
                    },
                }),
            ),
        ),
    );
    await act(async () => store.getState().advance(42));
    assert.equal(seen.length, 2);
    assert.notEqual(seen[0].camera, camera);
    assert.equal(seen[1].camera, camera);
    assert.equal(seen[1].time, 42);
    assert.equal(seen[1].elapsed, seen[0].elapsed);
});

it('keeps ongoing spring demand across the frame receipt and releases it on the final step', async (t) => {
    const root = await setup(t);
    const order: (string | number)[] = [];
    const store = await act(async () =>
        root.render(
            createElement(Job, {
                phase: 'finish',
                run: () => {
                    order.push('receipt');
                },
            }),
        ),
    );
    const runtime = getSceneRootRuntime(store);
    const original = globalThis.requestAnimationFrame;
    let callback: FrameRequestCallback | undefined;
    globalThis.requestAnimationFrame = (next) => {
        callback = next;
        return 1;
    };
    const disconnect = runtime.connect((frames) => order.push(frames));
    try {
        runtime.setVisible(true);
        const spring = {
            idle: false,
            advance() {
                order.push('advance');
            },
        };
        runtime.startAnimation(spring);
        order.length = 0;
        runtime.requestFrame();
        assert.ok(callback);
        callback(10);
        assert.deepEqual(order, ['advance', 2, 'receipt']);
        spring.idle = true;
        order.length = 0;
        runtime.requestFrame();
        callback(26);
        assert.deepEqual(order, ['receipt']);
    } finally {
        disconnect();
        if (original) globalThis.requestAnimationFrame = original;
        else Reflect.deleteProperty(globalThis, 'requestAnimationFrame');
    }
});
