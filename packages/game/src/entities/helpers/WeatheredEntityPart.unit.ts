import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRoot, extend } from '@react-three/fiber/legacy';
import { act, type ComponentProps, createElement } from 'react';
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene } from 'three';
import { WeatheredEntityPart } from './WeatheredEntityPart';

type PartProps = ComponentProps<typeof WeatheredEntityPart>;

// Reconcile real Three objects without requiring a GPU in Node.
async function withPartRoot(
    run: (render: (props: PartProps) => Promise<Scene>) => Promise<void>,
) {
    const scene = new Scene();
    extend({ Mesh });
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    const renderer = {
        render: () => undefined,
        setPixelRatio: () => undefined,
        setSize: () => undefined,
    };
    await root.configure({
        gl: renderer,
        scene,
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        frameloop: 'never',
    });
    const previousActEnvironment = Object.getOwnPropertyDescriptor(
        globalThis,
        'IS_REACT_ACT_ENVIRONMENT',
    );
    Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
        value: true,
        configurable: true,
    });
    try {
        await run(async (props) => {
            await act(async () => {
                root.render(createElement(WeatheredEntityPart, props));
            });
            return scene;
        });
    } finally {
        await act(async () => root.unmount());
        if (previousActEnvironment) {
            Object.defineProperty(
                globalThis,
                'IS_REACT_ACT_ENVIRONMENT',
                previousActEnvironment,
            );
        } else {
            Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        }
    }
}

function createNode() {
    return new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
}

describe('WeatheredEntityPart', () => {
    it('preserves hidden source mesh visibility', async () => {
        const node = createNode();
        node.visible = false;
        try {
            await withPartRoot(async (render) => {
                const scene = await render({ node });
                const meshes = scene.children.filter(
                    (child) => child instanceof Mesh,
                );
                assert.equal(meshes.length, 1);
                const [rendered] = meshes;
                assert.ok(rendered instanceof Mesh);
                assert.equal(rendered.visible, false);

                node.visible = true;
                await render({ node });
                assert.equal(
                    scene.children.find((child) => child instanceof Mesh),
                    rendered,
                );
                assert.equal(rendered.visible, true);
            });
        } finally {
            node.geometry.dispose();
            node.material.dispose();
        }
    });

    it('mounts no snow overlay on a part that takes no snow', async () => {
        const node = createNode();
        try {
            await withPartRoot(async (render) => {
                // A ground cutoff scaled by a zero multiplier would be 0,
                // which every weather reaches.
                const scene = await render({
                    node,
                    snow: { coverageMultiplier: 0 },
                    snowMinCoverage: 0.3,
                });
                const rendered = scene.children.find(
                    (child) => child instanceof Mesh,
                );
                assert.ok(rendered);
                assert.equal(rendered.children.length, 0);
            });
        } finally {
            node.geometry.dispose();
            node.material.dispose();
        }
    });
});
