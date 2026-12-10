import type { InstancedMesh, Scene } from 'three';

// A projection may start before the particle provider mounts, or outlive it
// on a Garden switch. Replace the list on membership changes only.
const poolsByScene = new WeakMap<Scene, readonly InstancedMesh[]>();
const empty: readonly InstancedMesh[] = [];

export function readParticlePools(scene: Scene) {
    return poolsByScene.get(scene) ?? empty;
}

export function registerParticlePools(
    scene: Scene,
    pools: readonly InstancedMesh[],
) {
    poolsByScene.set(scene, [...readParticlePools(scene), ...pools]);
    return () => {
        poolsByScene.set(
            scene,
            readParticlePools(scene).filter((pool) => !pools.includes(pool)),
        );
    };
}
