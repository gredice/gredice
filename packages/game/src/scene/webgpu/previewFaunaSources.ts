import { type InstancedMesh, Mesh, type Object3D, type Scene } from 'three';
import type { ActorGroundingShadowRegistry } from '../../entities/animals/actorGroundingShadowRegistry';

// Model parts and shadow slots can mount after the static terrain projection.
// Track membership per R3F root without walking the entire Garden each frame.
export type PreviewFaunaSource =
    | { kind: 'actor'; meshes: readonly Mesh[]; id: string }
    | {
          kind: 'shadows';
          root: InstancedMesh;
          registry: ActorGroundingShadowRegistry;
      };
const sourcesByScene = new WeakMap<Scene, Set<PreviewFaunaSource>>();

export function previewFaunaSources(scene: Scene) {
    let sources = sourcesByScene.get(scene);
    if (!sources) {
        sources = new Set();
        sourcesByScene.set(scene, sources);
    }
    return sources;
}

/** Capture the GLB model at mount, before runtime LOD transitions and other
 * scene helpers attach their own temporary draws under its pivots. */
export function previewActorMeshes(root: Object3D) {
    const meshes: Mesh[] = [];
    root.traverse((object) => {
        if (object instanceof Mesh) meshes.push(object);
    });
    return meshes;
}

export function registerPreviewFauna(scene: Scene, source: PreviewFaunaSource) {
    const sources = previewFaunaSources(scene);
    sources.add(source);
    return () => {
        sources.delete(source);
    };
}
