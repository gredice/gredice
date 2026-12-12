import * as THREE from 'three';
import {
    createPlantGeometryShell,
    disposePlantGeometryShell,
    finalizeStaticInstanceMatrixUpload,
    markStaticInstancedAttributeForUpload,
} from './plantInstanceBuffers';
import {
    midBillboardCardGeometry,
    type PlantBillboardCard,
} from './plantMidBillboardMaterial';

export interface BillboardInstanceItem {
    accent?: { color: string; value: number };
    card: PlantBillboardCard;
    color: string;
    position: readonly [number, number, number];
    scale: number;
    swayPhase: number;
}

// A card's tint, motion and painted produce always change together. Keep
// them in one upload alongside Three's separate instance matrices.
export function createPlantBillboardInstances(
    capacity: number,
    topology: 'owned' | 'shared' = 'owned',
) {
    // Shader prewarm owns its geometry. Live batches can share the quad even
    // when a change in visible plant count requires new instance buffers.
    const geometry =
        topology === 'shared'
            ? createPlantGeometryShell(midBillboardCardGeometry)
            : midBillboardCardGeometry.clone();
    const stride = 8;
    const data = new THREE.InstancedInterleavedBuffer(
        new Float32Array(capacity * stride),
        stride,
    );
    const tint = new THREE.InterleavedBufferAttribute(data, 3, 0);
    const swayPhase = new THREE.InterleavedBufferAttribute(data, 1, 3);
    const accent = new THREE.InterleavedBufferAttribute(data, 4, 4);
    geometry.setAttribute('instanceTint', tint);
    geometry.setAttribute('instanceSwayPhase', swayPhase);
    geometry.setAttribute('instanceAccent', accent);

    function dispose() {
        if (topology === 'shared') {
            disposePlantGeometryShell(geometry, midBillboardCardGeometry);
        } else {
            geometry.dispose();
        }
    }
    return { geometry, data, tint, swayPhase, accent, dispose };
}

export function updatePlantBillboardInstances(
    mesh: THREE.InstancedMesh,
    {
        data,
        tint,
        swayPhase,
        accent,
    }: ReturnType<typeof createPlantBillboardInstances>,
    items: readonly BillboardInstanceItem[],
) {
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    items.forEach((item, index) => {
        const { card, position, scale } = item;
        matrix.makeScale(card.halfWidth * scale, card.halfHeight * scale, 1);
        matrix.setPosition(
            position[0] + card.centerX * scale,
            position[1] + card.centerY * scale,
            position[2],
        );
        mesh.setMatrixAt(index, matrix);
        color.set(item.color);
        tint.setXYZ(index, color.r, color.g, color.b);
        swayPhase.setX(index, item.swayPhase);
        if (item.accent) {
            color.set(item.accent.color);
            accent.setXYZW(index, color.r, color.g, color.b, item.accent.value);
        } else {
            accent.setXYZW(index, 1, 1, 1, 0);
        }
    });
    finalizeStaticInstanceMatrixUpload(mesh, items.length);
    markStaticInstancedAttributeForUpload(data, items.length);
    // Card meshes have frustum culling disabled. A pick or bounds query
    // can recompute the new extent on demand, as for plant sprites.
    mesh.boundingBox = null;
    mesh.boundingSphere = null;
}
