import {
    Bone,
    Box3,
    BufferAttribute,
    BufferGeometry,
    DetachedBindMode,
    Material,
    Matrix4,
    Mesh,
    type MeshStandardMaterial,
    type Object3D,
    Skeleton,
    SkinnedMesh,
    Sphere,
    Texture,
    type WebGLRenderer,
} from 'three';
import {
    getMaterialShaderHooksWithoutCloudShadowAttenuation,
    registerCloudShadowAttenuationMaterialCandidate,
} from '../../scene/cloudShadowAttenuation';
import {
    acquireOwnedSharedGardenMaterial,
    getGardenMaterialSignature,
    registerGardenMaterialShaderHooks,
} from '../../scene/gardenMaterials';
import { inheritModelLodRadius } from '../../scene/modelLod/modelLod';
import {
    joinGeometryIndices,
    registerMergedModelLod,
} from '../../scene/modelLodGeometries';
import { faunaCullingBoundsScale } from './faunaActorCulling';
import { rigidFaunaPart } from './rigidFaunaBatches';

/**
 * Every vertex follows one bone. Three's skinning transforms normals like
 * directions, so the hook uses the cofactor matrix: pivots of the rabbit, the
 * cow and others scale unevenly while they breathe.
 */
const skinShaderHooks: Pick<
    Material,
    'customProgramCacheKey' | 'onBeforeCompile'
> = {
    customProgramCacheKey: () => 'fauna-rigid-skin-v1',
    onBeforeCompile(shader) {
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
attribute vec2 faunaFinish;
varying vec2 vFaunaFinish;`,
            )
            .replace(
                '#include <skinbase_vertex>',
                `mat4 faunaPart = getBoneMatrix( skinIndex.x );
vFaunaFinish = faunaFinish;`,
            )
            .replace(
                '#include <skinnormal_vertex>',
                `objectNormal = mat3(
    cross( faunaPart[ 1 ].xyz, faunaPart[ 2 ].xyz ),
    cross( faunaPart[ 2 ].xyz, faunaPart[ 0 ].xyz ),
    cross( faunaPart[ 0 ].xyz, faunaPart[ 1 ].xyz )
) * objectNormal;`,
            )
            .replace(
                '#include <skinning_vertex>',
                'transformed = ( faunaPart * vec4( transformed, 1.0 ) ).xyz;',
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                '#include <common>\nvarying vec2 vFaunaFinish;',
            )
            .replace(
                '#include <roughnessmap_fragment>',
                'float roughnessFactor = vFaunaFinish.x;',
            )
            .replace(
                '#include <metalnessmap_fragment>',
                'float metalnessFactor = vFaunaFinish.y;',
            );
    },
};
registerGardenMaterialShaderHooks(skinShaderHooks, 'fauna-rigid-skin-v1');

const rootInverse = new Matrix4();

type TextureUploader = Pick<WebGLRenderer, 'initTexture'>;

/** Reads the live part nodes, so rigs, mixers and pose code stay unaware of it. */
class RigidFaunaSkeleton extends Skeleton {
    constructor(
        private readonly root: Object3D,
        private readonly parts: readonly Mesh[],
        private readonly renderer: TextureUploader,
    ) {
        super(
            parts.map(() => new Bone()),
            parts.map(() => new Matrix4()),
        );
        this.computeBoneTexture();
    }

    /**
     * Three asks for the pose while it collects what a frame draws. The pose
     * goes to the GPU right here, before the first draw. By default it would go
     * right before the skin's own draw, and while the GPU still works on the
     * frame before, that stops the pass: a tiled GPU then stores and reloads
     * the multisampled picture once for every animal.
     */
    override update() {
        rootInverse.copy(this.root.matrixWorld).invert();
        for (const [index, part] of this.parts.entries()) {
            const { matrixWorld } = this.bones[index];
            if (this.isShown(part))
                matrixWorld.multiplyMatrices(rootInverse, part.matrixWorld);
            else matrixWorld.makeScale(0, 0, 0);
        }
        super.update();
        if (this.boneTexture) this.renderer.initTexture(this.boneTexture);
    }

    private isShown(part: Mesh) {
        let node = part.parent;
        while (node && node !== this.root) {
            if (!node.visible) return false;
            node = node.parent;
        }
        return true;
    }
}

type SkinPart = {
    mesh: Mesh;
    material: MeshStandardMaterial;
    /** Rest transform below the actor root. */
    matrix: Matrix4;
};

/** Colour, roughness and metalness move into the vertices. Anything else splits the skin. */
function surfaceKey(material: MeshStandardMaterial) {
    if (
        material.vertexColors ||
        getMaterialShaderHooksWithoutCloudShadowAttenuation(material)
            .onBeforeCompile !== Material.prototype.onBeforeCompile ||
        Object.values(material).some((value) => value instanceof Texture)
    )
        return undefined;
    return getGardenMaterialSignature(material, [
        'color',
        'metalness',
        'roughness',
    ]);
}

function createSkinGeometry(parts: readonly SkinPart[]) {
    const sources = parts.map(({ mesh }) => mesh.geometry);
    const vertices = sources.reduce(
        (total, { attributes }) => total + attributes.position.count,
        0,
    );
    const position = new BufferAttribute(new Float32Array(vertices * 3), 3);
    const normal = new BufferAttribute(new Float32Array(vertices * 3), 3);
    const color = new BufferAttribute(new Float32Array(vertices * 3), 3);
    const finish = new BufferAttribute(new Float32Array(vertices * 2), 2);
    const skinIndex = new BufferAttribute(new Uint8Array(vertices * 4), 4);
    // Three's own skinning draws the hover outline mask from these.
    const skinWeight = new BufferAttribute(
        new Uint8Array(vertices * 4),
        4,
        true,
    );
    let vertex = 0;
    for (const [bone, { mesh, material }] of parts.entries()) {
        const { position: from, normal: fromNormal } = mesh.geometry.attributes;
        const { r, g, b } = material.color;
        for (let i = 0; i < from.count; i++, vertex++) {
            position.setXYZ(vertex, from.getX(i), from.getY(i), from.getZ(i));
            normal.setXYZ(
                vertex,
                fromNormal.getX(i),
                fromNormal.getY(i),
                fromNormal.getZ(i),
            );
            color.setXYZ(vertex, r, g, b);
            finish.setXY(vertex, material.roughness, material.metalness);
            skinIndex.setX(vertex, bone);
            skinWeight.setX(vertex, 1);
        }
    }
    const geometry = new BufferGeometry();
    geometry.name = 'FaunaRigidSkin';
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', color);
    geometry.setAttribute('faunaFinish', finish);
    geometry.setAttribute('skinIndex', skinIndex);
    geometry.setAttribute('skinWeight', skinWeight);
    geometry.setIndex(new BufferAttribute(joinGeometryIndices(sources), 1));
    const box = new Box3();
    for (const { mesh, matrix } of parts) {
        const source = mesh.geometry;
        inheritModelLodRadius(geometry, source, matrix.getMaxScaleOnAxis());
        if (!source.boundingBox) source.computeBoundingBox();
        if (source.boundingBox)
            box.union(source.boundingBox.clone().applyMatrix4(matrix));
    }
    const bounds = box.getBoundingSphere(new Sphere());
    geometry.boundingBox = box;
    geometry.boundingSphere = bounds;
    registerMergedModelLod(geometry, sources);
    return {
        geometry,
        cullingBounds: new Sphere(
            bounds.center,
            bounds.radius * faunaCullingBoundsScale,
        ),
        users: 0,
    };
}

// Live actors of one model and variant draw the same geometry. The glTF stays borrowed.
const geometries = new WeakMap<
    Object3D,
    Map<string, ReturnType<typeof createSkinGeometry>>
>();

function acquireSkinGeometry(
    source: Object3D,
    group: string,
    parts: readonly SkinPart[],
) {
    let entries = geometries.get(source);
    if (!entries) {
        entries = new Map();
        geometries.set(source, entries);
    }
    const key = [
        group,
        ...parts.map(({ mesh, material }) =>
            [
                mesh.geometry.id,
                material.color.toArray(),
                material.roughness,
                material.metalness,
            ].join(),
        ),
    ].join('|');
    const owner = entries;
    const entry = owner.get(key) ?? createSkinGeometry(parts);
    owner.set(key, entry);
    entry.users++;
    return {
        geometry: entry.geometry,
        cullingBounds: entry.cullingBounds,
        release() {
            if (--entry.users > 0) return;
            owner.delete(key);
            entry.geometry.dispose();
        },
    };
}

function acquireSkinMaterial(group: string, source: MeshStandardMaterial) {
    return acquireOwnedSharedGardenMaterial(`fauna-rigid-skin:${group}`, () => {
        const material = source.clone();
        material.name = 'FaunaRigidSkin';
        material.color.setRGB(1, 1, 1);
        material.vertexColors = true;
        material.onBeforeCompile = skinShaderHooks.onBeforeCompile;
        material.customProgramCacheKey = skinShaderHooks.customProgramCacheKey;
        // Clouds decorate it before its first draw, so only one program links.
        material.addEventListener(
            'dispose',
            registerCloudShadowAttenuationMaterialCandidate(material),
        );
        return material;
    });
}

/**
 * Draws an actor's opaque rigid parts as one skinned mesh per kind of surface.
 * The rig still poses every part and the pointer still hits it, but the part
 * no longer draws itself. Transparent parts, custom shaders and parts added
 * later keep their own draw.
 */
export function acquireRigidFaunaSkin(
    root: Object3D,
    source: Object3D,
    renderer: TextureUploader,
    markRendered: () => void,
) {
    root.updateWorldMatrix(true, true);
    const surfaces = new Map<Material, string | undefined>();
    const groups = new Map<string, SkinPart[]>();
    root.traverse((object) => {
        const found = rigidFaunaPart(object);
        if (!found) return;
        const { mesh, material } = found;
        if (!surfaces.has(material))
            surfaces.set(material, surfaceKey(material));
        const surface = surfaces.get(material);
        // Read below the root: some actors appear at scale zero.
        const matrix = new Matrix4();
        for (
            let node: Object3D | null = object;
            node && node !== root;
            node = node.parent
        )
            matrix.premultiply(node.matrix);
        // A mirrored part needs its own winding.
        if (
            !surface ||
            !mesh.geometry.getAttribute('normal') ||
            matrix.determinant() <= 0
        )
            return;
        const key = [
            surface,
            mesh.receiveShadow,
            mesh.renderOrder,
            mesh.layers.mask,
        ].join('|');
        const part = { ...found, matrix };
        const parts = groups.get(key);
        if (parts) parts.push(part);
        else groups.set(key, [part]);
    });

    const skins: SkinnedMesh[] = [];
    const cleanups: (() => void)[] = [];
    for (const [group, parts] of groups) {
        const [first] = parts;
        if (parts.length < 2 || !first) continue;
        const meshes = parts.map(({ mesh }) => mesh);
        const shape = acquireSkinGeometry(source, group, parts);
        const surface = acquireSkinMaterial(group, first.material);
        const skeleton = new RigidFaunaSkeleton(root, meshes, renderer);
        skeleton.update();
        const skin = new SkinnedMesh(shape.geometry, surface.material);
        skin.name = `FaunaRigidSkin:${skins.length}`;
        skin.matrixAutoUpdate = false;
        skin.bindMode = DetachedBindMode;
        skin.bind(skeleton, skin.matrix);
        skin.boundingSphere = shape.cullingBounds;
        // The posed parts already answer Box3.setFromObject.
        skin.boundingBox = new Box3();
        skin.receiveShadow = first.mesh.receiveShadow;
        skin.renderOrder = first.mesh.renderOrder;
        skin.layers.mask = first.mesh.layers.mask;
        skin.onBeforeRender = markRendered;
        // Pickers that skip hidden objects reach the parts through the skin.
        skin.raycast = (raycaster, intersections) => {
            for (const mesh of meshes)
                Mesh.prototype.raycast.call(mesh, raycaster, intersections);
        };
        for (const mesh of meshes) {
            mesh.visible = false;
            mesh.raycast = () => undefined;
        }
        root.add(skin);
        skins.push(skin);
        cleanups.push(() => {
            skin.removeFromParent();
            for (const mesh of meshes) {
                mesh.visible = true;
                mesh.raycast = Mesh.prototype.raycast;
            }
            skeleton.dispose();
            shape.release();
            surface.release();
        });
    }
    return {
        skins,
        release() {
            for (const cleanup of cleanups.splice(0)) cleanup();
        },
    };
}
