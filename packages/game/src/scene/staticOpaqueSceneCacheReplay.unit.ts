import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BufferGeometry,
    DirectionalLight,
    Float32BufferAttribute,
    LessDepth,
    type Material,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    NoBlending,
    OneFactor,
    OrthographicCamera,
    Scene,
    SrcAlphaFactor,
    Texture,
    Vector2,
    Vector4,
    ZeroFactor,
} from 'three';
import { applyGroundPatchMaterial } from '../entities/helpers/groundPatchMaterial';
import { retainCloudShadowAttenuationMaterial } from './cloudShadowAttenuation';
import { createFakeWebGlRenderer } from './fakeWebGlRenderer.fixture';
import { linkMeshesAhead } from './rendererPrograms';
import {
    createStaticOpaqueSceneCacheFinder,
    createStaticOpaqueSceneCacheMarker,
    createStaticOpaqueSceneCacheReplay,
    isStaticOpaqueSceneCacheReplayEligible,
} from './staticOpaqueSceneCacheReplay';

function createTriangleGeometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
        'position',
        new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
    );
    return geometry;
}

function createPasses() {
    const textures = {
        colorTexture: new Texture(),
        depthTexture: new Texture(),
        samples: 4,
    };
    const finder = createStaticOpaqueSceneCacheFinder(textures);
    const marker = createStaticOpaqueSceneCacheMarker(textures);
    const replay = createStaticOpaqueSceneCacheReplay({
        colorFunction: '',
        finderTexture: new Texture(),
        ...textures,
    });
    return {
        dispose: () => {
            finder.dispose();
            marker.dispose();
            replay.dispose();
        },
        finder,
        marker,
        replay,
    };
}

function getBlendFactors(material: Material) {
    return {
        alpha: [material.blendSrcAlpha, material.blendDstAlpha],
        color: [material.blendSrc, material.blendDst],
    };
}

describe('static opaque scene cache replay', () => {
    it('replays the near layer and the one behind it in one draw', () => {
        const { dispose, replay } = createPasses();
        const { mesh } = replay;

        assert.deepEqual(replay.scene.children, [mesh]);
        assert.equal(replay.estimatedBytes, 72);
        assert.equal(replay.submissionCount, 1);
        assert.equal(replay.triangleCount, 2);
        assert.equal(mesh.frustumCulled, false);
        assert.equal(mesh.renderOrder, -999);
        // Blending would make a tile-based GPU shade the sky under the garden.
        assert.equal(mesh.material.blending, NoBlending);
        assert.equal(mesh.material.alphaToCoverage, true);
        // Each triangle covers the canvas. Its z names the layer.
        assert.deepEqual(
            Array.from(mesh.geometry.getAttribute('position').array),
            [-1, 3, 0, -1, -1, 0, 3, -1, 0, -1, 3, 1, -1, -1, 1, 3, -1, 1],
        );

        // A garden that Next.js hides draws with it again when it returns.
        dispose();
        assert.deepEqual(replay.scene.children, [mesh]);
    });

    it('marks the samples behind a near surface in alpha alone', () => {
        const { dispose, marker } = createPasses();
        const { material } = marker.mesh;

        assert.equal(material.depthFunc, LessDepth);
        assert.equal(material.depthWrite, false);
        assert.deepEqual(getBlendFactors(material), {
            alpha: [ZeroFactor, SrcAlphaFactor],
            color: [ZeroFactor, OneFactor],
        });
        dispose();
    });

    it('keeps the color under the work of the finder', () => {
        const { dispose, finder } = createPasses();
        const { material } = finder.mesh;

        assert.equal(material.depthTest, false);
        assert.deepEqual(getBlendFactors(material), {
            alpha: [OneFactor, ZeroFactor],
            color: [ZeroFactor, OneFactor],
        });
        dispose();
    });

    it('draws all passes with programs linked before the lights arrive', () => {
        const { renderer, state } = createFakeWebGlRenderer();
        const { dispose, finder, marker, replay } = createPasses();
        const camera = new OrthographicCamera();
        const scene = new Scene();
        const passes = [marker.mesh, finder.mesh, replay.mesh];
        assert.equal(linkMeshesAhead(renderer, passes, camera, scene), true);
        assert.equal(state.linked, 3);

        const light = new DirectionalLight();
        light.castShadow = true;
        scene.add(light, replay.scene);
        renderer.render(marker.mesh, camera);
        renderer.render(finder.mesh, camera);
        renderer.render(scene, camera);
        assert.deepEqual([state.linked, state.draws], [3, 3]);
        dispose();
    });

    it('accepts stable built-in opaque meshes', () => {
        const geometry = createTriangleGeometry();
        const material = new MeshBasicMaterial();
        const mesh = new Mesh(geometry, material);

        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), true);

        geometry.dispose();
        material.dispose();
    });

    it('accepts the known static ground-patch shader without accepting arbitrary hooks', () => {
        const geometry = createTriangleGeometry();
        const material = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'grass',
            {},
        );
        const mesh = new Mesh(geometry, material);

        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), true);
        const cloudLease = retainCloudShadowAttenuationMaterial(material, {
            bounds: { value: new Vector4(-10, -10, 0.05, 0.05) },
            hardness: { value: 0 },
            map: { value: null },
            projection: { value: new Vector2(0.5, -0.25) },
            strength: { value: 0.8 },
        });
        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), true);
        cloudLease.release();

        const otherGroundPatchMaterial = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'sand',
            {},
        );
        material.customProgramCacheKey =
            otherGroundPatchMaterial.customProgramCacheKey;
        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), false);

        material.onBeforeCompile = () => {};
        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), false);

        geometry.dispose();
        material.dispose();
        otherGroundPatchMaterial.dispose();
    });

    it('fails closed for silhouettes that need uncached shader behavior', () => {
        const geometry = createTriangleGeometry();
        const material = new MeshBasicMaterial({ alphaTest: 0.1 });
        const mesh = new Mesh(geometry, material);

        assert.equal(isStaticOpaqueSceneCacheReplayEligible(mesh), false);

        geometry.dispose();
        material.dispose();
    });
});
