import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    type IUniform,
    MirroredRepeatWrapping,
    WebGLRenderTarget,
} from 'three';
import {
    bindGrassPatchFields,
    createGrassPatchFieldPainter,
    grassPatchFieldSize,
} from './grassPatchFields';

type Renderer = Parameters<typeof createGrassPatchFieldPainter>[0];

function fakeRenderer() {
    const drawnTargets: unknown[] = [];
    const linkTargets: unknown[] = [];
    const links: (() => void)[] = [];
    let target: WebGLRenderTarget | null = null;
    const state = { contextLost: false, presenting: false };
    const renderer: Renderer = {
        compileAsync: (scene) => {
            linkTargets.push(target);
            return new Promise((resolve) => {
                links.push(() => resolve(scene));
            });
        },
        getContext: () => ({ isContextLost: () => state.contextLost }),
        getRenderTarget: () => target,
        render: () => {
            drawnTargets.push(target);
        },
        setRenderTarget: (next) => {
            target = next;
        },
        xr: {
            get isPresenting() {
                return state.presenting;
            },
        },
    };
    return {
        drawnTargets,
        linkTargets,
        async finishLinks() {
            for (const finish of links.splice(0)) finish();
            await Promise.resolve();
        },
        renderer,
        state,
    };
}

function boundUniforms(renderer: object, lawn = true) {
    const uniforms: Record<string, IUniform> = {};
    bindGrassPatchFields(uniforms, renderer, lawn);
    return uniforms;
}

describe('grass patch fields', () => {
    it('shares one renderer’s uniforms between its materials only', () => {
        const { renderer } = fakeRenderer();
        const first = boundUniforms(renderer);
        const second = boundUniforms(renderer);
        const other = boundUniforms(fakeRenderer().renderer);

        for (const name of ['uGrassPatchFields', 'uGrassPatchFieldsReady']) {
            assert.equal(first[name], second[name]);
            assert.notEqual(first[name], other[name]);
        }
        // Until the texture is drawn the ground works the pattern out.
        assert.equal(first.uGrassPatchFieldsReady.value, 0);
        assert.equal(first.uGrassPatchFields.value, null);
    });

    it('draws the texture once, after its shader has linked', async () => {
        const fake = fakeRenderer();
        const { drawnTargets, linkTargets, renderer } = fake;
        const uniforms = boundUniforms(renderer);
        const painter = createGrassPatchFieldPainter(renderer);

        painter.update();
        painter.update();
        assert.equal(linkTargets.length, 1);
        assert.equal(drawnTargets.length, 0);
        assert.equal(uniforms.uGrassPatchFieldsReady.value, 0);

        await fake.finishLinks();
        painter.update();
        painter.update();
        assert.equal(drawnTargets.length, 1);
        assert.equal(uniforms.uGrassPatchFieldsReady.value, 1);

        const [target] = drawnTargets;
        assert.ok(target instanceof WebGLRenderTarget);
        // The program is linked for the target it draws into.
        assert.equal(linkTargets[0], target);
        assert.equal(uniforms.uGrassPatchFields.value, target.texture);
        assert.equal(target.width, grassPatchFieldSize);
        assert.equal(target.texture.wrapS, MirroredRepeatWrapping);
        assert.equal(target.texture.wrapT, MirroredRepeatWrapping);
        assert.equal(renderer.getRenderTarget(), null);
    });

    it('waits for a lawn, a live context and the end of an XR session', () => {
        const { linkTargets, renderer, state } = fakeRenderer();
        const painter = createGrassPatchFieldPainter(renderer);

        painter.update();
        boundUniforms(renderer, false);
        painter.update();
        assert.equal(linkTargets.length, 0);

        boundUniforms(renderer);
        state.contextLost = true;
        painter.update();
        state.contextLost = false;
        state.presenting = true;
        painter.update();
        assert.equal(linkTargets.length, 0);

        state.presenting = false;
        painter.update();
        assert.equal(linkTargets.length, 1);
    });

    it('works the pattern out again after a reset, and then draws anew', async () => {
        const fake = fakeRenderer();
        const { drawnTargets, renderer } = fake;
        const uniforms = boundUniforms(renderer);
        const painter = createGrassPatchFieldPainter(renderer);
        painter.update();
        await fake.finishLinks();
        painter.update();

        const [first] = drawnTargets;
        assert.ok(first instanceof WebGLRenderTarget);
        let disposed = 0;
        first.addEventListener('dispose', () => {
            disposed += 1;
        });
        painter.reset();
        assert.equal(uniforms.uGrassPatchFieldsReady.value, 0);
        assert.equal(uniforms.uGrassPatchFields.value, null);
        assert.equal(disposed, 1);

        painter.update();
        await fake.finishLinks();
        painter.update();
        assert.equal(uniforms.uGrassPatchFieldsReady.value, 1);
        assert.notEqual(drawnTargets[1], first);
    });

    it('ignores a link that finishes after the reset', async () => {
        const fake = fakeRenderer();
        const { drawnTargets, linkTargets, renderer } = fake;
        const uniforms = boundUniforms(renderer);
        const painter = createGrassPatchFieldPainter(renderer);
        painter.update();
        painter.reset();
        await fake.finishLinks();

        painter.update();
        assert.equal(linkTargets.length, 2);
        assert.equal(drawnTargets.length, 0);
        assert.equal(uniforms.uGrassPatchFieldsReady.value, 0);
    });
});
