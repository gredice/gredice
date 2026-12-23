import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MeshStandardMaterial, ShaderLib, Vector4 } from 'three';
import { gameShadeVeil } from '../scene/gameArtStyle';
import { waterNightLight } from '../scene/waterColorState';
import {
    createWaterBlockMaterial,
    createWaterSurfaceUniforms,
    injectWaterBlockShader,
    type WaterBlockMaterialSettings,
} from './waterBlockMaterial';

function settings(
    overrides: Partial<WaterBlockMaterialSettings> = {},
): WaterBlockMaterialSettings {
    return {
        discardInnerEdges: false,
        foamCorners: new Vector4(0, 0, 0, 0),
        foamEdges: new Vector4(1, 0, 1, 0),
        style: 'standard',
        timeUniform: { value: 0 },
        useFoamAttributes: true,
        useLocalPositionAttribute: true,
        useShoreDepthAttribute: true,
        useWaterDepthAttribute: true,
        waterDepth: 1,
        waterTopLocalY: 0.2,
        ...overrides,
    };
}

describe('createWaterBlockMaterial', () => {
    it('is a lit standard material with wet roughness and no metalness', () => {
        const material = createWaterBlockMaterial(settings());

        assert.ok(material instanceof MeshStandardMaterial);
        assert.equal(material.metalness, 0);
        assert.ok(material.roughness >= 0.1 && material.roughness <= 0.2);
        // The body is opaque and writes depth, so far walls never paint over
        // near ones.
        assert.equal(material.depthWrite, true);

        material.dispose();
    });

    it('draws the water once unless its far lips show through', () => {
        for (const waterfall of [
            undefined,
            'extras',
            'lip',
            'sides',
        ] as const) {
            const material = createWaterBlockMaterial(settings({ waterfall }));

            assert.equal(material.transparent, true);
            assert.equal(material.forceSinglePass, true, waterfall);

            material.dispose();
        }

        const shallow = createWaterBlockMaterial(
            settings({ lipsShowThrough: true, waterfall: 'lip' }),
        );
        assert.equal(shallow.forceSinglePass, false);
        shallow.dispose();
    });

    it('keeps the water shader when a preview clones the material', () => {
        const material = createWaterBlockMaterial(settings());
        const preview = material.clone();

        assert.equal(preview.onBeforeCompile, material.onBeforeCompile);
        assert.equal(
            preview.customProgramCacheKey(),
            material.customProgramCacheKey(),
        );
        assert.deepEqual(preview.defines, material.defines);
        assert.ok('USE_WATER_FOAM_ATTRIBUTES' in (preview.defines ?? {}));

        material.dispose();
        preview.dispose();
    });
});

describe('injectWaterBlockShader', () => {
    it('finds every anchor in the three.js standard shader', () => {
        const shader = {
            fragmentShader: ShaderLib.standard.fragmentShader,
            uniforms: {},
            vertexShader: ShaderLib.standard.vertexShader,
        };

        injectWaterBlockShader(shader, { uWaterShallow: { value: 1 } });

        assert.ok('uWaterShallow' in shader.uniforms);
        assert.match(shader.vertexShader, /varying vec3 vWaterWorldPosition;/);
        assert.match(shader.vertexShader, /vWaterWorldPosition = /);
        assert.match(shader.fragmentShader, /uniform vec3 uWaterShallow;/);
        assert.match(
            shader.fragmentShader,
            /diffuseColor = vec4\( waterAlbedo/,
        );
        assert.doesNotMatch(shader.fragmentShader, /#include <color_fragment>/);

        // The sheen cap runs after the lights, and the shared sky rim and
        // surface gradient that extend `lights_fragment_end`.
        const lightsEnd = shader.fragmentShader.indexOf(
            '#include <lights_fragment_end>',
        );
        const sheen = shader.fragmentShader.indexOf(
            'reflectedLight.directSpecular = min(',
        );
        assert.ok(lightsEnd >= 0 && sheen > lightsEnd);

        // The night dimming follows, so it scales the light the shade veil
        // has already graded. Night is read as the veil reads it.
        const night = shader.fragmentShader.indexOf(
            'reflectedLight.indirectDiffuse *= waterNightKeep;',
        );
        assert.ok(night > sheen);
        assert.match(shader.fragmentShader, /uniform vec3 uWaterNightKeep;/);
        assert.match(shader.fragmentShader, /uniform vec3 uWaterNightLift;/);
        assert.match(
            shader.fragmentShader,
            /hemisphereLights\[ 0 \]\.groundColor/,
        );
        assert.match(
            shader.fragmentShader,
            new RegExp(
                `smoothstep\\(\\s*${gameShadeVeil.blueStart.toFixed(4)},\\s*${gameShadeVeil.blueEnd.toFixed(4)},`,
            ),
        );
    });
});

describe('createWaterSurfaceUniforms', () => {
    it('dims standard water at night and leaves swamp water its light', () => {
        const standard = createWaterSurfaceUniforms(settings());
        const swamp = createWaterSurfaceUniforms(settings({ style: 'swamp' }));

        assert.deepEqual(
            standard.uWaterNightKeep.value.toArray(),
            waterNightLight.standard.keep,
        );
        assert.deepEqual(
            standard.uWaterNightLift.value.toArray(),
            waterNightLight.standard.lift,
        );
        assert.deepEqual(swamp.uWaterNightKeep.value.toArray(), [1, 1, 1]);
        assert.deepEqual(swamp.uWaterNightLift.value.toArray(), [0, 0, 0]);
        // Dimmer, never tinted: the three channels keep about the same
        // share, and the lift adds no blue.
        const { keep, lift } = waterNightLight.standard;
        assert.ok(Math.max(...keep) < 0.6 && Math.min(...keep) > 0.3);
        assert.ok(Math.max(...keep) - Math.min(...keep) <= 0.05);
        assert.equal(lift[2], 0);
    });
});
