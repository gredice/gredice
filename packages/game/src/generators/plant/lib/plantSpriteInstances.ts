import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';
import {
    finalizeStaticInstanceMatrixUpload,
    markStaticInstancedAttributeForUpload,
} from './plantInstanceBuffers';
import { midBillboardVertexShader } from './plantMidBillboardMaterial';
import type { PlantSpriteTile } from './plantSpriteAtlas';

export type PlantSpriteItem = {
    position: readonly [number, number, number];
    scale: number;
    swayPhase: number;
    tint: readonly [number, number, number];
    tile: PlantSpriteTile;
};

// One opaque, alpha-tested draw for the entire mid layer. Tile colors are
// albedo, so dusk, night, weather and cloud shadows follow the live scene.
export const plantSpriteAlphaTest = 0.4;
const plantSpriteFragmentShader = /* glsl */ `
    uniform sampler2D uPlantAtlas;
    varying vec2 vMidBillboardUv;
    varying vec3 vMidBillboardTint;

    void main() {
        vec4 texel = texture2D(uPlantAtlas, vMidBillboardUv);
        if (texel.a < ${plantSpriteAlphaTest.toFixed(2)}) discard;
        csm_DiffuseColor = vec4(texel.rgb * vMidBillboardTint, 1.0);
        csm_FragNormal = normalize(viewMatrix[1].xyz);
    }
`;

export function createWebGlPlantSpriteMaterial(
    uniforms: Record<string, THREE.IUniform<unknown>>,
    atlas: THREE.Texture | null,
) {
    return new CustomShaderMaterial({
        baseMaterial: THREE.MeshLambertMaterial,
        vertexShader: `#define PLANT_SPRITE 1\n${midBillboardVertexShader}`,
        fragmentShader: plantSpriteFragmentShader,
        uniforms: {
            ...uniforms,
            uDepthBias: { value: 0 },
            uPlantAtlas: { value: atlas },
        },
    });
}

export function createPlantSpriteInstances(capacity: number) {
    const geometry = new THREE.PlaneGeometry(2, 2);
    const stride = 9;
    const data = new THREE.InstancedInterleavedBuffer(
        new Float32Array(capacity * stride),
        stride,
    );
    const tile = new THREE.InterleavedBufferAttribute(data, 3, 0);
    const center = new THREE.InterleavedBufferAttribute(data, 2, 3);
    const sway = new THREE.InterleavedBufferAttribute(data, 1, 5);
    const tint = new THREE.InterleavedBufferAttribute(data, 3, 6);
    geometry.setAttribute('instanceTile', tile);
    geometry.setAttribute('instanceCenter', center);
    geometry.setAttribute('instanceSwayPhase', sway);
    geometry.setAttribute('instanceTint', tint);
    return { geometry, data, tile, center, sway, tint };
}

export function updatePlantSpriteInstances(
    mesh: THREE.InstancedMesh,
    buffers: ReturnType<typeof createPlantSpriteInstances>,
    items: readonly PlantSpriteItem[],
) {
    const matrix = new THREE.Matrix4();
    items.forEach(({ tile, position, scale, swayPhase, tint }, index) => {
        const half = tile.extent * 0.5;
        matrix.makeScale(half * scale, half * scale, 1);
        matrix.setPosition(...position);
        mesh.setMatrixAt(index, matrix);
        buffers.tile.setXYZ(index, tile.u, tile.v, tile.uvSize);
        buffers.center.setXY(index, tile.centerX / half, tile.centerY / half);
        buffers.sway.setX(index, swayPhase);
        buffers.tint.setXYZ(index, tint[0], tint[1], tint[2]);
    });
    finalizeStaticInstanceMatrixUpload(mesh, items.length);
    // Let Three recompute bounds on demand if a batch moves between beds.
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
    markStaticInstancedAttributeForUpload(buffers.data, items.length);
}
