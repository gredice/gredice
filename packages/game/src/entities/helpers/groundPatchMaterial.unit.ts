import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Color, MeshStandardMaterial } from 'three';
import { createFrostSurfaceUniforms } from '../../scene/cold/frostSurfaceShader';
import { getGardenMaterialInstalledShaderHookSignature } from '../../scene/gardenMaterials';
import { dryGroundBaseColor } from '../dryGroundPalette';
import {
    applyGroundPatchMaterial,
    groundSurfaceColors,
} from './groundPatchMaterial';

// Only its identity matters: ground materials share uniforms per renderer.
const renderer = {};

function hexOf(material: MeshStandardMaterial) {
    return `#${material.color.getHexString()}`;
}

describe('ground patch material presets', () => {
    it('owns the colour of shared and code-coloured ground', () => {
        // Old colours, as the blocks and other callers still pass them in.
        const snow = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#f0f7ff', roughness: 1 }),
            'snow',
            {},
        );
        const swamp = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#5d6042', roughness: 1 }),
            'swampDirt',
            {},
        );
        const dry = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#493329', roughness: 1 }),
            'dryDirt',
            {},
        );
        const sandCorner = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#ab8a49', roughness: 0.8 }),
            'sand',
            {},
        );

        assert.equal(hexOf(snow), groundSurfaceColors.snow);
        assert.equal(hexOf(swamp), groundSurfaceColors.swampDirt);
        assert.equal(hexOf(dry), dryGroundBaseColor);
        assert.equal(hexOf(sandCorner), groundSurfaceColors.sand);
        for (const material of [snow, swamp, dry, sandCorner]) {
            assert.equal(material.roughness, 0.8);
        }
    });

    it('leaves model-coloured ground as authored', () => {
        const grass = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#16330a', roughness: 0.75 }),
            'grass',
            {},
        );
        const dirt = applyGroundPatchMaterial(
            new MeshStandardMaterial({ color: '#8c683d', roughness: 0.8 }),
            'dirt',
            {},
        );

        assert.equal(hexOf(grass), '#16330a');
        assert.equal(hexOf(dirt), '#8c683d');
        assert.equal(grass.roughness, 0.75);
    });

    it('uses the darker bed soil role even when the source is shared with bare ground', () => {
        const earth = new MeshStandardMaterial({ color: '#71432c' });
        const bed = applyGroundPatchMaterial(
            earth.clone(),
            'raisedBedSoil',
            {},
        );
        assert.equal(hexOf(bed), '#583928');
        assert.equal(bed.roughness, 0.85);
        assert.ok(bed.color.r < earth.color.r && bed.color.r > bed.color.g);
        assert.ok(bed.color.g > bed.color.b);
    });

    it('keeps snow a tinted neutral and the other grounds warm', () => {
        const snow = new Color(groundSurfaceColors.snow);
        assert.ok(snow.b > snow.r, 'snow leans cool');
        assert.ok(snow.r < 0.95, 'snow is never pure white');
        for (const value of [
            groundSurfaceColors.sand,
            groundSurfaceColors.swampDirt,
            dryGroundBaseColor,
        ]) {
            const color = new Color(value);
            assert.ok(color.r > color.b, `${value} leans warm`);
        }
    });

    it('shares the shader across surface presets while keeping each material’s uniforms and packet identity', () => {
        for (const pattern of ['vertex', 'pixel'] as const) {
            const grass = applyGroundPatchMaterial(
                new MeshStandardMaterial(),
                'grass',
                { pattern },
            );
            const sand = applyGroundPatchMaterial(
                new MeshStandardMaterial(),
                'sand',
                { pattern },
            );
            const grassShader = compile(grass);
            const sandShader = compile(sand);
            assert.equal(
                grass.customProgramCacheKey(),
                sand.customProgramCacheKey(),
            );
            assert.equal(grassShader.vertexShader, sandShader.vertexShader);
            assert.equal(grassShader.fragmentShader, sandShader.fragmentShader);
            assert.notDeepEqual(
                grassShader.uniforms.uGroundPatchMode,
                sandShader.uniforms.uGroundPatchMode,
            );
            assert.notEqual(
                getGardenMaterialInstalledShaderHookSignature(grass),
                getGardenMaterialInstalledShaderHookSignature(sand),
            );
        }
    });

    it('skips detail noise only where the grass or sand mask is guaranteed zero', () => {
        const top = compile(
            applyGroundPatchMaterial(new MeshStandardMaterial(), 'grass', {}),
        );
        const rim = compile(
            applyGroundPatchMaterial(new MeshStandardMaterial(), 'sand', {
                pattern: 'vertex',
            }),
        );
        for (const source of [top.fragmentShader, rim.vertexShader]) {
            // The four octaves sum to at most 15/16, so replacing midNoise
            // by 1 here gives a conservative upper bound on the final field.
            assert.match(
                source,
                /if \(largeNoise \* largeWeight \+ midWeight < threshold\) \{\s*return 0\.0;\s*\}\s*float midNoise = groundPatchFbm\(/,
            );
            assert.match(
                source,
                /return largeNoise \* largeWeight \+ midNoise \* midWeight;/,
            );
            assert.match(
                source,
                /if \(stripMask == 0\.0\) \{\s*return vec2\(0\.0\);\s*\}\s*float continuityBreak = /,
            );
            assert.match(
                source,
                /return vec2\(stripMask \* continuityBreak, 0\.0\);/,
            );
        }
    });

    it('frosts raised-bed soil with the shared frost uniforms', () => {
        const frost = createFrostSurfaceUniforms();
        const soil = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            { frost, wetPatches: [{ center: [0, 0], halfSize: [1, 1] }] },
        );
        const shader = compile(soil);
        assert.equal(shader.uniforms.uGrediceFrostIntensity, frost.intensity);
        assert.equal(
            shader.uniforms.uGrediceFrostSparkleTime,
            frost.sparkleTime,
        );
        assert.equal(
            shader.uniforms.uGrediceFrostSparkleAmount,
            frost.sparkleAmount,
        );
        const fragment = shader.fragmentShader;
        // After the soil patches, before lighting; sparkles before output.
        assert.ok(
            fragment.indexOf('applyGroundPatches(diffuseColor.rgb') <
                fragment.indexOf('float grediceFrostAmount'),
        );
        assert.ok(
            fragment.indexOf('float grediceFrostAmount') <
                fragment.indexOf('#include <roughnessmap_fragment>'),
        );
        assert.match(
            fragment,
            /#include <roughnessmap_fragment>\s*roughnessFactor = mix\(roughnessFactor, 0\.85/,
        );
        assert.match(
            fragment,
            /grediceFrostSparkle\);\s*#include <opaque_fragment>/,
        );
        assert.match(fragment, /vec3 frostWorld = vGroundPatchWorldPosition;/);
        // Watered soil washes the frost away completely: the full watered
        // footprint, not the attenuated wet tint.
        assert.match(
            fragment,
            /frostDry = 1\.0 - clamp\(groundPatchWetCoverage\(vGroundPatchWorldPosition\)/,
        );
        assert.match(
            fragment,
            /float groundPatchWetCoverage\(vec3 worldPosition\)/,
        );
        assert.doesNotMatch(
            fragment.slice(fragment.indexOf('float groundPatchWetCoverage')),
            /uGroundPatchWetStrength/,
        );
        assert.notEqual(
            soil.customProgramCacheKey(),
            applyGroundPatchMaterial(
                new MeshStandardMaterial(),
                'raisedBedSoil',
                { wetPatches: [{ center: [0, 0], halfSize: [1, 1] }] },
            ).customProgramCacheKey(),
        );
    });

    it('omits the wet-patch uniforms and loops on dry materials', () => {
        const soil = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            { frost: createFrostSurfaceUniforms() },
        );
        const shader = compile(soil);
        assert.doesNotMatch(
            shader.fragmentShader,
            /groundPatchWet|uGroundPatchWet/,
        );
        assert.ok(!('uGroundPatchWetPatchCenters' in shader.uniforms));
        assert.match(shader.fragmentShader, /uGrediceFrostIntensity/);
        const wetSoil = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            {
                frost: createFrostSurfaceUniforms(),
                wetPatches: [{ center: [0, 0], halfSize: [1, 1] }],
            },
        );
        assert.notEqual(
            soil.customProgramCacheKey(),
            wetSoil.customProgramCacheKey(),
        );
    });

    it('works the patches out per vertex for thin edge pieces', () => {
        const pixel = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'grass',
            {},
        );
        const vertex = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'grass',
            { pattern: 'vertex' },
        );
        const pixelShader = compile(pixel);
        const shader = compile(vertex);
        // The same pattern, in the vertex stage.
        assert.match(shader.vertexShader, /uniform float uGroundPatchMode;/);
        assert.match(shader.vertexShader, /float groundPatchFbm\(vec3 p\)/);
        assert.match(
            shader.vertexShader,
            /#include <worldpos_vertex>[\s\S]*vGroundPatchMasks = groundPatchMasks\(\(modelMatrix \* groundPatchMaskPosition\)\.xyz\);/,
        );
        // No noise per pixel: only the blend of the interpolated masks.
        assert.doesNotMatch(
            shader.fragmentShader,
            /groundPatchFbm|groundPatchNoise|groundPatchMasks\(/,
        );
        assert.match(
            shader.fragmentShader,
            /#include <color_fragment>\s*diffuseColor\.rgb = applyGroundPatchMasks\(diffuseColor\.rgb, vGroundPatchMasks\);/,
        );
        assert.match(
            pixelShader.fragmentShader,
            /applyGroundPatchMasks\(baseColor, groundPatchMasks\(worldPosition\)\)/,
        );
        assert.doesNotMatch(pixelShader.vertexShader, /vGroundPatchMasks/);
        // Same preset uniforms, so the edge shows the top's colours.
        for (const name of [
            'uGroundPatchMode',
            'uGroundPatchLightStrength',
            'uGroundPatchDarkStrength',
        ]) {
            assert.deepEqual(shader.uniforms[name], pixelShader.uniforms[name]);
        }
        assert.notEqual(
            vertex.customProgramCacheKey(),
            pixel.customProgramCacheKey(),
        );
        assert.match(vertex.customProgramCacheKey(), /:vertex-pattern$/);
    });

    it('keeps the per-pixel pattern for wet patches', () => {
        const soil = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            {
                pattern: 'vertex',
                wetPatches: [{ center: [0, 0], halfSize: [1, 1] }],
            },
        );
        const shader = compile(soil);
        assert.doesNotMatch(shader.vertexShader, /vGroundPatchMasks/);
        assert.match(shader.fragmentShader, /groundPatchWetMask\(/);
        assert.match(
            shader.fragmentShader,
            /if \(edge >= 1\.0\) \{\s*continue;\s*\}\s*float wetPatch = 1\.0 - smoothstep\(0\.58, 1\.0, edge\);\s*float mottled = /,
        );
        assert.doesNotMatch(soil.customProgramCacheKey(), /vertex-pattern/);
    });

    it('reads the weather world position per vertex under integrated weather', () => {
        const weatherVarying = 'varying vec3 vGrediceWeatherWorldPosition;\n';
        const shader = compile(
            applyGroundPatchMaterial(new MeshStandardMaterial(), 'grass', {
                pattern: 'vertex',
            }),
            weatherVarying,
            weatherVarying,
        );
        // The weather varying stays the only world position varying.
        assert.doesNotMatch(shader.vertexShader, /vGroundPatchWorldPosition/);
        assert.doesNotMatch(
            shader.fragmentShader,
            /varying vec3 vGroundPatchWorldPosition/,
        );
        assert.match(shader.vertexShader, /vGroundPatchMasks = /);
    });

    it('adds no frost without frost uniforms or over the integrated frost', () => {
        const plain = compile(
            applyGroundPatchMaterial(new MeshStandardMaterial(), 'grass', {}),
        );
        assert.doesNotMatch(plain.fragmentShader, /Frost/);

        const integrated = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            { frost: createFrostSurfaceUniforms() },
        );
        const shader = compile(
            integrated,
            'uniform float uGrediceFrostIntensity;\n',
        );
        assert.equal(
            shader.fragmentShader.match(/float grediceFrostAmount/g),
            null,
        );
    });
});

function compile(
    material: MeshStandardMaterial,
    existingPars = '',
    existingVertexPars = '',
) {
    const shader = {
        fragmentShader: `${existingPars}#include <common>
void main() {
    vec4 diffuseColor = vec4(1.0);
    #include <color_fragment>
    #include <roughnessmap_fragment>
    #include <opaque_fragment>
}`,
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: `${existingVertexPars}#include <common>
void main() {
    #include <worldpos_vertex>
}`,
    };
    Reflect.apply(material.onBeforeCompile, material, [shader, renderer]);
    return shader;
}
