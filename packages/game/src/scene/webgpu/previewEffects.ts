import {
    InstancedBufferAttribute,
    InstancedMesh,
    MeshStandardMaterial,
    type Scene,
} from 'three';
import { readParticlePools } from '../../particles/particlePools';
import type { createOpaquePreviewLighting } from './opaquePreviewLighting';

function projectPool(
    source: InstancedMesh,
    projection: Scene,
    lighting?: ReturnType<typeof createOpaquePreviewLighting>,
) {
    if (!(source.material instanceof MeshStandardMaterial)) return;
    const material = lighting?.createMaterial(source.material);
    const mesh = new InstancedMesh(
        source.geometry,
        material ?? source.material,
        0,
    );
    mesh.name = source.name;
    const matrices = source.instanceMatrix;
    // The projected draw borrows the live CPU transforms. Its upload ranges,
    // GPU buffer and disposal are independent of the source WebGL mesh.
    mesh.instanceMatrix = new InstancedBufferAttribute(
        matrices.array,
        matrices.itemSize,
    ).setUsage(matrices.usage);
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.frustumCulled = source.frustumCulled;
    mesh.renderOrder = source.renderOrder;
    mesh.layers.mask = source.layers.mask;
    projection.add(mesh);
    let version = -1;
    return {
        update(scene: Scene) {
            mesh.count = source.count;
            let root = source.parent;
            while (root && root !== scene && root.visible) root = root.parent;
            mesh.visible =
                source.visible &&
                source.count > 0 &&
                root === scene &&
                scene.visible;
            if (!mesh.visible) return;
            mesh.matrix.copy(source.matrixWorld);
            mesh.matrixWorldNeedsUpdate = true;
            if (matrices.version === version) return;
            mesh.instanceMatrix.clearUpdateRanges();
            mesh.instanceMatrix.addUpdateRange(
                0,
                mesh.count * matrices.itemSize,
            );
            mesh.instanceMatrix.needsUpdate = true;
            // Respawns may be across the board. Both frustum culling and the
            // transparent sort require the current active instances' bounds.
            mesh.computeBoundingSphere();
            version = matrices.version;
        },
        dispose() {
            mesh.removeFromParent();
            mesh.dispose();
            material?.dispose();
        },
    };
}

/** ParticleSystem owns the physics, lifetime and compact active prefix. */
export function createPreviewEffects(
    source: Scene,
    projection: Scene,
    lighting?: ReturnType<typeof createOpaquePreviewLighting>,
) {
    let previous: readonly InstancedMesh[] | undefined;
    const pools = new Map<
        InstancedMesh,
        NonNullable<ReturnType<typeof projectPool>>
    >();
    return {
        update() {
            const mounted = readParticlePools(source);
            if (previous !== mounted) {
                for (const [object, pool] of pools) {
                    if (mounted.includes(object)) continue;
                    pool.dispose();
                    pools.delete(object);
                }
                for (const object of mounted) {
                    if (pools.has(object)) continue;
                    const pool = projectPool(object, projection, lighting);
                    if (pool) pools.set(object, pool);
                }
                previous = mounted;
            }
            for (const pool of pools.values()) pool.update(source);
        },
        dispose() {
            for (const pool of pools.values()) pool.dispose();
            pools.clear();
        },
    };
}
