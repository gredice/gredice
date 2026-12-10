import {
    DoubleSide,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedMesh,
    type Material,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    type Object3D,
    type Scene,
    Sphere,
} from 'three';
import { attribute, uv, vec3, wgslFn } from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import {
    actorGroundingShadowTintScale,
    contactShadowMultiplyBlending,
    contactShadowTint,
} from '../contactShadowStyle';
import { getModelLodMaterialSource } from '../modelLod/modelLodMaterialOwnership';
import type { createOpaquePreviewLighting } from './opaquePreviewLighting';
import {
    type PreviewFaunaSource,
    previewFaunaSources,
} from './previewFaunaSources';

type Lighting = ReturnType<typeof createOpaquePreviewLighting>;

function visibleInScene(object: Object3D, scene: Scene) {
    let ancestor: Object3D | null = object;
    while (ancestor?.visible) {
        if (ancestor === scene) return true;
        ancestor = ancestor.parent;
    }
    return false;
}

// The live rigid GLB hierarchy owns animation, LOD geometry, and picking. A
// projected draw reports visibility back to the original pose-culling callback.
function projectActor(
    sourceScene: Scene,
    target: Scene,
    entry: Extract<PreviewFaunaSource, { kind: 'actor' }>,
    lighting?: Lighting,
) {
    const materials = new Map<Material, Material>();
    const translate = (surface: Material) => {
        // Both previews switch to the next geometry when the source fade
        // finishes. Its outgoing GLSL mask must not outlive the transition.
        const material = getModelLodMaterialSource(surface) ?? surface;
        if (!lighting) return material;
        const existing = materials.get(material);
        if (existing) return existing;
        if (!(material instanceof MeshStandardMaterial))
            throw new Error(
                `Unsupported Garden actor material ${material.type}`,
            );
        const translated = lighting.createMaterial(material);
        materials.set(material, translated);
        return translated;
    };
    const resolve = (surface: Mesh['material']) =>
        Array.isArray(surface) ? surface.map(translate) : translate(surface);
    const parts = entry.meshes.map((source) => {
        const mesh = new Mesh(source.geometry, resolve(source.material));
        mesh.name = source.name;
        mesh.userData.gardenPreviewActor = entry.id;
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = source.receiveShadow;
        mesh.castShadow = source.castShadow;
        mesh.renderOrder = source.renderOrder;
        mesh.frustumCulled = source.frustumCulled;
        mesh.layers.mask = source.layers.mask;
        if (
            'boundingSphere' in source &&
            source.boundingSphere instanceof Sphere
        )
            Object.assign(mesh, { boundingSphere: source.boundingSphere });
        mesh.onBeforeRender = (...args) => source.onBeforeRender(...args);
        target.add(mesh);
        return { source, mesh, surface: source.material };
    });
    return {
        update() {
            let shadowsChanged = false;
            for (const part of parts) {
                const { source, mesh } = part;
                if (part.surface !== source.material) {
                    mesh.material = resolve(source.material);
                    part.surface = source.material;
                }
                const visible = visibleInScene(source, sourceScene);
                if (
                    mesh.castShadow &&
                    (mesh.visible !== visible ||
                        (visible && !mesh.matrix.equals(source.matrixWorld)))
                )
                    shadowsChanged = true;
                mesh.geometry = source.geometry;
                mesh.visible = visible;
                mesh.matrix.copy(source.matrixWorld);
                mesh.matrixWorldNeedsUpdate = true;
            }
            return shadowsChanged;
        },
        dispose() {
            for (const { mesh } of parts) mesh.removeFromParent();
            for (const material of materials.values()) material.dispose();
            return parts.some(({ mesh }) => mesh.visible && mesh.castShadow);
        },
    };
}

// ActorGroundingShadows multiplies the displayed WebGL colour. Native Three
// blends in a linear target before output conversion. Convert the authored
// multiplier there, preserving the destination alpha with the same blend state.
const groundingColor =
    wgslFn(`fn gardenGroundingColor(coords: vec2f, opacity: f32, tint: vec3f, scale: f32, display: f32) -> vec4f {
    let p = coords * 2.0 - 1.0;
    let r = dot(p, p);
    let fade = 1.0 - smoothstep(0.08, 1.0, r);
    let alpha = opacity * fade * fade;
    if (r >= 1.0 || alpha <= 0.001) { discard; }
    let multiplier = mix(vec3f(1.0), tint, clamp(alpha * scale, 0.0, 1.0));
    if (display > 0.5) { return vec4f(multiplier, 1.0); }
    return vec4f(pow((multiplier + 0.055) / 1.055, vec3f(2.4)), 1.0);
}`);

function projectGroundingShadows(
    sourceScene: Scene,
    target: Scene,
    { root, registry }: Extract<PreviewFaunaSource, { kind: 'shadows' }>,
    lighting?: Lighting,
) {
    const mesh = new InstancedMesh(
        root.geometry,
        root.material,
        root.instanceMatrix.count,
    );
    const matrix = new Matrix4();
    mesh.name = root.name;
    mesh.userData.gardenPreviewGrounding = true;
    mesh.count = 0;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = root.frustumCulled;
    mesh.renderOrder = root.renderOrder;
    mesh.layers.mask = root.layers.mask;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const opacity = new InstancedBufferAttribute(
        new Float32Array(root.instanceMatrix.count),
        1,
    ).setUsage(DynamicDrawUsage);
    let material: MeshBasicNodeMaterial | undefined;
    if (lighting) {
        material = new MeshBasicNodeMaterial({
            ...contactShadowMultiplyBlending,
            depthTest: true,
            depthWrite: false,
            side: DoubleSide,
            transparent: true,
            forceSinglePass: true, // ShaderMaterial draws the two-sided plane once.
            fog: false,
            toneMapped: false,
        });
        material.name = 'GardenPreviewActorGrounding';
        mesh.geometry = root.geometry.clone();
        mesh.geometry.setAttribute('groundingOpacity', opacity);
        material.fragmentNode = new ConvertNode<'vec4'>(
            groundingColor({
                coords: uv(),
                opacity: attribute('groundingOpacity', 'float'),
                tint: vec3(...contactShadowTint),
                scale: actorGroundingShadowTintScale,
                display: lighting.displayOutput ? 1 : 0,
            }),
            'vec4',
        );
        mesh.material = material;
    }
    target.add(mesh);
    let slots: number[] = [];
    let membership = -1;
    let matrixVersion = -1;
    return {
        update() {
            mesh.visible = visibleInScene(root, sourceScene);
            mesh.matrix.copy(root.matrixWorld);
            mesh.matrixWorldNeedsUpdate = true;
            const revision = registry.getMembershipVersion();
            if (
                membership !== revision ||
                matrixVersion !== root.instanceMatrix.version
            ) {
                if (membership !== revision) {
                    slots = registry
                        .getEntries()
                        .filter(
                            (entry) =>
                                entry.kind === 'actor' &&
                                (entry.species === 'bird' ||
                                    entry.species === 'butterfly'),
                        )
                        .map((entry) => entry.slot);
                    membership = revision;
                }
                let count = 0;
                for (const slot of slots) {
                    if (slot >= root.count) continue;
                    root.getMatrixAt(slot, matrix);
                    // The grounding system zero-scales hidden/high-altitude actors.
                    if (matrix.elements[5] <= 0) continue;
                    if (lighting) opacity.setX(count, matrix.elements[5]);
                    mesh.setMatrixAt(count++, matrix);
                }
                mesh.count = count;
                mesh.instanceMatrix.needsUpdate = true;
                if (lighting) opacity.needsUpdate = true;
                matrixVersion = root.instanceMatrix.version;
            }
            mesh.visible &&= mesh.count > 0;
            return false;
        },
        dispose() {
            mesh.removeFromParent();
            mesh.dispose();
            if (lighting) mesh.geometry.dispose();
            material?.dispose();
            return false;
        },
    };
}

export function createPreviewFauna(
    sourceScene: Scene,
    target: Scene,
    lighting?: Lighting,
) {
    const sources = previewFaunaSources(sourceScene);
    const projections = new Map<
        PreviewFaunaSource,
        ReturnType<typeof projectActor>
    >();
    return {
        update() {
            let shadowsChanged = false;
            for (const [source, projection] of projections) {
                if (sources.has(source)) continue;
                if (projection.dispose()) shadowsChanged = true;
                projections.delete(source);
            }
            for (const source of sources) {
                let projection = projections.get(source);
                if (!projection) {
                    projection =
                        source.kind === 'actor'
                            ? projectActor(
                                  sourceScene,
                                  target,
                                  source,
                                  lighting,
                              )
                            : projectGroundingShadows(
                                  sourceScene,
                                  target,
                                  source,
                                  lighting,
                              );
                    projections.set(source, projection);
                }
                if (projection.update()) shadowsChanged = true;
            }
            return shadowsChanged;
        },
        dispose() {
            for (const projection of projections.values()) projection.dispose();
            projections.clear();
        },
    };
}
