import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshStandardMaterial, ShaderMaterial, Texture } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { createGroundPatchMaterial } from '../../entities/helpers/groundPatchMaterial';
import { createGardenPacketMaterial } from '../gardenPacketMaterials';
import {
    bindIdleBreathingMaterial,
    createIdleBreathingUniforms,
} from '../idleBreathing';
import { createWeatherSurfaceMaterialWithInactiveShader } from '../inactiveMaterialShader';
import { createOpaquePreviewMaterial } from './opaquePreviewMaterials';

test('borrows compatible stock props and rejects cutouts and unknown shaders', () => {
    const prop = new MeshStandardMaterial({
        map: new Texture(),
        vertexColors: true,
    });
    assert.equal(createOpaquePreviewMaterial(prop), prop);
    assert.equal(
        createOpaquePreviewMaterial(
            new MeshStandardMaterial({ alphaTest: 0.5 }),
        ),
        undefined,
    );
    assert.equal(createOpaquePreviewMaterial(new ShaderMaterial()), undefined);
    prop.onBeforeCompile = () => {};
    assert.equal(createOpaquePreviewMaterial(prop), undefined);
});

test('ports both terrain sampling modes through the stock packet material lease', () => {
    const base = new MeshStandardMaterial({
        map: new Texture(),
        color: 0x997700,
    });
    for (const pattern of ['vertex', 'pixel'] as const) {
        const source = createGroundPatchMaterial(base, 'sand', { pattern });
        assert.ok(source instanceof MeshStandardMaterial);
        const packet = createGardenPacketMaterial(source);
        const hook = packet.onBeforeCompile;
        const material = createOpaquePreviewMaterial(packet);
        assert.ok(material instanceof MeshStandardNodeMaterial);
        assert.equal(material.map, base.map);
        assert.equal(material.color.getHex(), source.color.getHex());
        assert.equal(material.roughness, source.roughness);
        assert.ok(material.colorNode);
        assert.equal(packet.onBeforeCompile, hook);
    }
});

test('only unwraps weather and canopy handlers while their uniforms are inactive', () => {
    const base = new MeshStandardMaterial();
    const ground = createGroundPatchMaterial(base, 'grass', {});
    assert.ok(ground instanceof MeshStandardMaterial);
    const wetnessUniform = { value: 0 };
    const weather = createWeatherSurfaceMaterialWithInactiveShader(ground, {
        rain: {
            bounds: { min: [0, 0, 0], max: [1, 1, 1] },
            darkness: 0.9,
            enabled: true,
            glossiness: 1,
            puddleStrengthUniform: { value: 0 },
            topSurfaceBias: 0,
            wetnessUniform,
        },
        snow: {
            amountUniform: { value: 0 },
            color: 0xffffff,
            enabled: false,
            lift: 0,
            maxThickness: 0,
            noiseInfluence: 0,
            noiseScale: 1,
            slopeExponent: 1,
        },
    });
    assert.ok(
        createOpaquePreviewMaterial(weather) instanceof
            MeshStandardNodeMaterial,
    );
    wetnessUniform.value = 0.1;
    assert.equal(createOpaquePreviewMaterial(weather), undefined);

    const canopy = base.clone();
    const breathing = createIdleBreathingUniforms({ value: 0 });
    const cleanup = bindIdleBreathingMaterial(canopy, breathing);
    assert.equal(createOpaquePreviewMaterial(canopy), canopy);
    breathing.grediceIdleBreathAmplitude.value = 0.025;
    assert.equal(createOpaquePreviewMaterial(canopy), undefined);
    cleanup();
    assert.equal(createOpaquePreviewMaterial(canopy), canopy);
});
