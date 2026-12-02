import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Color, MeshStandardMaterial } from 'three';
import { createFrostSurfaceUniforms } from '../../scene/cold/frostSurfaceShader';
import { dryGroundBaseColor } from '../dryGroundPalette';
import {
    applyGroundPatchMaterial,
    groundSurfaceColors,
} from './groundPatchMaterial';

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

function compile(material: MeshStandardMaterial, existingPars = '') {
    const shader = {
        fragmentShader: `${existingPars}#include <common>
void main() {
    vec4 diffuseColor = vec4(1.0);
    #include <color_fragment>
    #include <roughnessmap_fragment>
    #include <opaque_fragment>
}`,
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: `#include <common>
void main() {
    #include <worldpos_vertex>
}`,
    };
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    return shader;
}
