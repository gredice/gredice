import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    type IUniform,
    type Material,
    MeshStandardMaterial,
    ShaderLib,
} from 'three';
import {
    createCloudShadowMaterialUniforms,
    retainCloudShadowAttenuationMaterial,
} from '../cloudShadowAttenuation';
import {
    bindIdleBreathingMaterial,
    createIdleBreathingUniforms,
} from '../idleBreathing';
import { createModelLodFadeMaterial } from './modelLodFade';

function compile(material: Material) {
    const uniforms: Record<string, IUniform> = {};
    const shader = {
        fragmentShader: ShaderLib.standard.fragmentShader,
        vertexShader: ShaderLib.standard.vertexShader,
        uniforms,
    };
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    return shader;
}

describe('LOD fade material composition', () => {
    for (const incoming of [false, true]) {
        it(`uses the latest ${incoming ? 'incoming' : 'outgoing'} mask on a previously fading material`, () => {
            const base = new MeshStandardMaterial();
            const previousProgress = { value: 0.1 };
            const progress = { value: 0.8 };
            const previous = createModelLodFadeMaterial(
                base,
                !incoming,
                previousProgress,
            );
            const next = createModelLodFadeMaterial(
                previous,
                incoming,
                progress,
            );
            const shader = compile(next);
            assert.equal(
                shader.fragmentShader.match(/uniform float modelLodProgress;/g)
                    ?.length,
                1,
            );
            assert.equal(
                shader.fragmentShader.match(/float modelLodNoise =/g)?.length,
                1,
            );
            assert.equal(shader.uniforms.modelLodProgress, progress);
            assert.equal(shader.uniforms.modelLodIncoming?.value, incoming);
            assert.equal(
                compile(previous).uniforms.modelLodProgress,
                previousProgress,
            );
            assert.equal(
                previous.customProgramCacheKey(),
                next.customProgramCacheKey(),
            );
            next.dispose();
            previous.dispose();
            base.dispose();
        });
    }

    for (const cloudFirst of [false, true]) {
        it(`preserves instanced breathing when cloud shadows attach ${cloudFirst ? 'before' : 'after'} the breathing hook`, () => {
            const source = new MeshStandardMaterial();
            const weather = createCloudShadowMaterialUniforms();
            const breathing = createIdleBreathingUniforms({ value: 15 });
            const earlyCloud =
                cloudFirst &&
                retainCloudShadowAttenuationMaterial(source, weather);
            const releaseBreathing = bindIdleBreathingMaterial(
                source,
                breathing,
            );
            const lateCloud =
                !cloudFirst &&
                retainCloudShadowAttenuationMaterial(source, weather);
            const progress = { value: 0.6 };
            const fade = createModelLodFadeMaterial(source, true, progress);
            const fadeCloud = retainCloudShadowAttenuationMaterial(
                fade,
                weather,
            );
            const shader = compile(fade);
            assert.equal(
                shader.vertexShader.match(
                    /varying vec3 vGrediceCloudShadowWorldPosition;/g,
                )?.length,
                1,
            );
            assert.equal(
                shader.fragmentShader.match(/float grediceCloudShadowAmount\(/g)
                    ?.length,
                1,
            );
            assert.match(
                shader.vertexShader,
                /instanceMatrix \* grediceIdleBreathAnchor/,
            );
            assert.equal(
                shader.uniforms.grediceIdleBreathTime,
                breathing.grediceIdleBreathTime,
            );
            assert.equal(
                shader.uniforms.grediceCloudShadowStrength,
                weather.strength,
            );
            assert.equal(shader.uniforms.modelLodProgress, progress);
            fadeCloud.release();
            fade.dispose();
            if (lateCloud) lateCloud.release();
            releaseBreathing();
            if (earlyCloud) earlyCloud.release();
            source.dispose();
        });
    }
});
