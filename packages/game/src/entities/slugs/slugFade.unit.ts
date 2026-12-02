import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BoxGeometry,
    type IUniform,
    type Material,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    ShaderLib,
} from 'three';
import { supportsModelLodFadeMaterial } from '../../scene/modelLod/modelLodFade';
import { createSlugFadeMaterial, prepareSlugMesh } from './slugFade';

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

describe('slug fade', () => {
    it('masks pixels by the slug visibility instead of blending', () => {
        const source = new MeshStandardMaterial({ opacity: 0.4 });
        const visibility = { value: 0.5 };
        const material = createSlugFadeMaterial(source, visibility);
        // Opacity stays 1 whatever the fade: blending would show the joint
        // domes inside each neighbouring segment as bands.
        assert.equal(material.opacity, 1);
        assert.equal(material.depthWrite, true);
        assert.equal(source.opacity, 0.4);
        const shader = compile(material);
        assert.equal(shader.uniforms.slugVisibility, visibility);
        assert.equal(
            shader.fragmentShader.match(/uniform float slugVisibility;/g)
                ?.length,
            1,
        );
        const mask = shader.fragmentShader.indexOf(
            '>= slugVisibility) discard;',
        );
        assert.ok(
            mask > shader.fragmentShader.indexOf('<clipping_planes_fragment>'),
        );
        // The mask is anchored to the pixel, so every part of one slug drops
        // the same pixels and the kept ones show only the nearest surface.
        assert.match(
            shader.fragmentShader,
            /ivec2 slugFadePixel = ivec2\(gl_FragCoord\.xy\) & 3;/,
        );
        assert.notEqual(
            material.customProgramCacheKey(),
            source.customProgramCacheKey(),
        );
        material.dispose();
        source.dispose();
    });

    it('dithers evenly: none, a checkerboard at half, all at full', () => {
        const material = createSlugFadeMaterial(new MeshStandardMaterial(), {
            value: 1,
        });
        const table = compile(material)
            .fragmentShader.match(/float\[16\]\(([^)]*)\)/)?.[1]
            ?.split(',')
            .map(Number);
        assert.deepEqual(
            [...(table ?? [])].sort((left, right) => left - right),
            Array.from({ length: 16 }, (_, index) => index),
        );
        const kept = (visibility: number) =>
            Array.from({ length: 16 }, (_, index) => {
                const threshold = ((table?.[index] ?? 16) + 0.5) / 16;
                return threshold < visibility;
            });
        assert.ok(kept(0).every((pixel) => !pixel));
        assert.ok(kept(1).every(Boolean));
        assert.deepEqual(
            kept(0.5),
            Array.from(
                { length: 16 },
                (_, index) => ((index % 4) + Math.floor(index / 4)) % 2 === 0,
            ),
        );
        // Each sixteenth of visibility keeps one more pixel of every 4 x 4.
        for (let step = 0; step <= 16; step++) {
            assert.equal(kept(step / 16).filter(Boolean).length, step);
        }
        material.dispose();
    });

    it('stays out of model LOD, which would simplify the jointed body', () => {
        const material = createSlugFadeMaterial(new MeshStandardMaterial(), {
            value: 1,
        });
        assert.equal(material.transparent, true);
        assert.equal(supportsModelLodFadeMaterial(material), false);
        material.dispose();
    });

    it('gives every material of one slug the same visibility', () => {
        const visibility = { value: 1 };
        const materials: Material[] = [];
        const geometry = new BoxGeometry();
        const single = new Mesh(geometry, new MeshStandardMaterial());
        const multi = new Mesh(geometry, [
            new MeshStandardMaterial(),
            new MeshBasicMaterial(),
        ]);
        single.receiveShadow = true;
        prepareSlugMesh(single, materials, visibility);
        prepareSlugMesh(multi, materials, visibility);
        assert.equal(materials.length, 3);
        assert.equal(single.receiveShadow, false);
        assert.deepEqual(
            [single.material, ...[multi.material].flat()],
            materials,
        );
        visibility.value = 0.25;
        for (const material of materials) {
            assert.equal(
                compile(material).uniforms.slugVisibility?.value,
                0.25,
            );
            material.dispose();
        }
        geometry.dispose();
    });
});
