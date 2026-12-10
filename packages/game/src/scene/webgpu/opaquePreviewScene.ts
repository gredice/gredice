import {
    AmbientLight,
    Color,
    DirectionalLight,
    Fog,
    FogExp2,
    HemisphereLight,
    InstancedBufferAttribute,
    InstancedMesh,
    type Material,
    Matrix4,
    Mesh,
    Scene,
    Vector3,
} from 'three';
import { readStaticRenderPacketCullingSource } from '../compiler/staticRenderPacketVisibility';
import { createOpaquePreviewLighting } from './opaquePreviewLighting';
import { createOpaquePreviewMaterial } from './opaquePreviewMaterials';
import { createPreviewEffects } from './previewEffects';
import { createPreviewFauna } from './previewFauna';

function isStableOpaqueGardenMesh(mesh: Mesh) {
    const { name } = mesh;
    if (name.startsWith('StaticRenderPacket:')) {
        return (
            !name.includes(':fallback:') &&
            readStaticRenderPacketCullingSource(mesh)?.aggregate !== false
        );
    }
    return (
        (name.startsWith('MergedBlockChunk:') ||
            name.startsWith('BlockInstances:')) &&
        !name.includes(':lifted') &&
        !name.includes(':lod-fade')
    );
}

function borrowMesh(source: Mesh, material: Material) {
    const mesh =
        source instanceof InstancedMesh
            ? borrowInstances(source, material)
            : new Mesh(source.geometry, material);
    mesh.name = source.name;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.renderOrder = source.renderOrder;
    mesh.frustumCulled = source.frustumCulled;
    mesh.layers.mask = source.layers.mask;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(source.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
    return mesh;
}

function borrowInstances(source: InstancedMesh, material: Material) {
    const mesh = new InstancedMesh(source.geometry, material, source.count);
    const matrix = new Matrix4();
    // Native packet aggregates expose a view over a shared interleaved buffer.
    // Copy its authored transforms into a normal Three instancing attribute.
    for (let index = 0; index < source.count; index++) {
        source.getMatrixAt(index, matrix);
        mesh.setMatrixAt(index, matrix);
    }
    const color = source.instanceColor?.clone();
    if (color instanceof InstancedBufferAttribute) mesh.instanceColor = color;
    mesh.boundingBox = source.boundingBox?.clone() ?? null;
    mesh.boundingSphere = source.boundingSphere?.clone() ?? null;
    return mesh;
}

function mirrorSun(source: DirectionalLight, scene: Scene) {
    const light = source.clone(false);
    const shadow = light.shadow;
    shadow.autoUpdate = false;
    shadow.needsUpdate = true;
    scene.add(light, light.target);
    const position = new Vector3();
    const target = new Vector3();
    return {
        light,
        sync() {
            source.getWorldPosition(position);
            source.target.getWorldPosition(target);
            const authoredShadow = source.shadow;
            const camera = authoredShadow.camera;
            const shadowCamera = shadow.camera;
            if (
                !light.position.equals(position) ||
                !light.target.position.equals(target) ||
                light.castShadow !== source.castShadow ||
                !shadow.mapSize.equals(authoredShadow.mapSize) ||
                shadowCamera.left !== camera.left ||
                shadowCamera.right !== camera.right ||
                shadowCamera.top !== camera.top ||
                shadowCamera.bottom !== camera.bottom ||
                shadowCamera.near !== camera.near ||
                shadowCamera.far !== camera.far ||
                shadowCamera.zoom !== camera.zoom
            ) {
                light.position.copy(position);
                light.target.position.copy(target);
                light.castShadow = source.castShadow;
                shadow.mapSize.copy(authoredShadow.mapSize);
                shadowCamera.left = camera.left;
                shadowCamera.right = camera.right;
                shadowCamera.top = camera.top;
                shadowCamera.bottom = camera.bottom;
                shadowCamera.near = camera.near;
                shadowCamera.far = camera.far;
                shadowCamera.zoom = camera.zoom;
                shadowCamera.updateProjectionMatrix();
                shadow.needsUpdate = true;
            }
            light.color.copy(source.color);
            light.intensity = source.intensity;
            light.visible = source.visible;
            shadow.intensity = authoredShadow.intensity;
            shadow.bias = authoredShadow.bias;
            shadow.normalBias = authoredShadow.normalBias;
            shadow.radius = authoredShadow.radius;
        },
    };
}

/** The live Garden owns simulation, mesh resources, and picking. Both preview
 * renderers draw its static projection and the same live actors and effects. */
export function createOpaquePreviewScene(
    source: Scene,
    backend: 'webgl' | 'webgpu',
    displayOutput = false,
) {
    source.updateMatrixWorld();
    const scene = new Scene();
    scene.name = 'GardenRendererPreview';
    const lighting =
        backend === 'webgpu'
            ? createOpaquePreviewLighting(displayOutput)
            : undefined;
    const displayBackground = new Color();
    let displayFog: Scene['fog'] = null;
    let sourceHemisphere: HemisphereLight | undefined;
    let sourceSun: DirectionalLight | undefined;
    const meshes: Mesh[] = [];
    const materialCache = new Map<Material, Material | undefined>();
    const ownedMaterials = new Set<Material>();
    const lightUpdates: Array<() => void> = [];
    const suns: DirectionalLight[] = [];
    const excludedMaterials = new Set<string>();
    let texturedMeshes = 0;
    let terrainMeshes = 0;
    let instanceCount = 0;
    let triangleCount = 0;
    source.traverseVisible((object) => {
        if (object instanceof DirectionalLight) {
            sourceSun ??= object;
            const sun = mirrorSun(object, scene);
            suns.push(sun.light);
            lightUpdates.push(sun.sync);
            return;
        }
        if (object instanceof HemisphereLight) {
            sourceHemisphere ??= object;
            const light = object.clone(false);
            scene.add(light);
            lightUpdates.push(() => {
                object.getWorldPosition(light.position);
                light.color.copy(object.color);
                light.groundColor.copy(object.groundColor);
                light.intensity = object.intensity;
                light.visible = object.visible;
            });
            return;
        }
        if (object instanceof AmbientLight) {
            const light = object.clone(false);
            scene.add(light);
            lightUpdates.push(() => {
                light.color.copy(object.color);
                light.intensity = object.intensity;
                light.visible = object.visible;
            });
            return;
        }
        if (!(object instanceof Mesh) || !isStableOpaqueGardenMesh(object))
            return;
        const { geometry, material } = object;
        if (
            Array.isArray(material) ||
            !material.visible ||
            material.transparent ||
            material.alphaTest > 0 ||
            material.alphaHash ||
            !geometry.getAttribute('position')
        )
            return;
        if (!materialCache.has(material)) {
            const nodeMaterial = createOpaquePreviewMaterial(
                material,
                lighting,
            );
            materialCache.set(material, nodeMaterial);
            if (nodeMaterial && nodeMaterial !== material)
                ownedMaterials.add(nodeMaterial);
        }
        const translated = materialCache.get(material);
        if (!translated) {
            excludedMaterials.add(material.name || material.type);
            return;
        }
        const count = object instanceof InstancedMesh ? object.count : 1;
        if (count === 0) return;
        const mesh = borrowMesh(
            object,
            backend === 'webgpu' ? translated : material,
        );
        scene.add(mesh);
        meshes.push(mesh);
        const available =
            geometry.getIndex()?.count ??
            geometry.getAttribute('position').count;
        const drawCount = Math.min(
            available - geometry.drawRange.start,
            geometry.drawRange.count,
        );
        instanceCount += count;
        triangleCount += (drawCount / 3) * count;
        if ('map' in material && material.map) texturedMeshes++;
        if (
            ('colorNode' in translated && translated.colorNode) ||
            object.name.includes('TerrainRim:')
        )
            terrainMeshes++;
    });

    const fauna = createPreviewFauna(source, scene, lighting);
    const effects = createPreviewEffects(source, scene, lighting);
    return {
        scene,
        displayOutput,
        meshCount: meshes.length,
        stats: {
            texturedMeshes,
            terrainMeshes,
            instanceCount,
            triangleCount,
            excludedMaterials: [...excludedMaterials].sort(),
        },
        update() {
            scene.background =
                displayOutput && source.background instanceof Color
                    ? displayBackground.copyLinearToSRGB(source.background)
                    : source.background;
            scene.environment = source.environment;
            scene.environmentIntensity = source.environmentIntensity;
            scene.environmentRotation.copy(source.environmentRotation);
            if (displayOutput && source.fog) {
                if (source.fog instanceof Fog) {
                    if (!(displayFog instanceof Fog))
                        displayFog = source.fog.clone();
                    displayFog.near = source.fog.near;
                    displayFog.far = source.fog.far;
                } else {
                    if (!(displayFog instanceof FogExp2))
                        displayFog = source.fog.clone();
                    displayFog.density = source.fog.density;
                }
                displayFog.color.copyLinearToSRGB(source.fog.color);
                scene.fog = displayFog;
            } else {
                scene.fog = source.fog;
            }
            for (const sync of lightUpdates) sync();
            lighting?.update(sourceHemisphere, sourceSun);
            if (fauna.update()) {
                for (const light of suns) light.shadow.needsUpdate = true;
            }
            effects.update();
        },
        dispose() {
            effects.dispose();
            fauna.dispose();
            for (const mesh of meshes) {
                if (mesh instanceof InstancedMesh) mesh.dispose();
            }
            for (const material of ownedMaterials) material.dispose();
            for (const light of suns) light.dispose();
            scene.clear();
        },
    };
}
