import {
    BufferAttribute,
    type BufferGeometry,
    Mesh,
    MeshStandardMaterial,
    type Object3D,
    Sphere,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { meshGeometryLayoutSignature } from '../../scene/compiler/meshBuffers';
import { getGardenMaterialSignature } from '../../scene/gardenMaterials';
import { inheritModelLodRadius } from '../../scene/modelLod/modelLod';
import { canGenerateModelLod } from '../../scene/modelLodGeometries';
import {
    faunaCullingBoundsScale,
    hasRigidFaunaRenderCallbacks,
} from './faunaActorCulling';

type GeometryEntry = {
    geometry: BufferGeometry;
    bounds: Sphere;
    users: number;
};

// Only committed, live actor models retain outputs. Source GLTF data is borrowed.
const geometries = new WeakMap<Object3D, Map<string, GeometryEntry>>();

// Only these pivots have compatible rigid details in the pet and farm rigs.
// Legs, ears and other independently posed nodes retain their own transforms.
const detailParents = {
    Cat: ['Cat_HeadPivot'],
    Chicken: ['Chicken_HeadPivot'],
    Cow: ['Cow_HeadPivot', 'Cow_BodyPivot'],
    Goat: ['Goat_HeadPivot'],
    Horse: ['Horse_HeadPivot', 'Horse_BodyPivot'],
    Piglet: ['Piglet_HeadPivot'],
    Rabbit: ['Rabbit_HeadPivot', 'Rabbit_BodyPivot'],
    Sheep: undefined,
    Squirrel: ['Squirrel_HeadPivot', 'Squirrel_BodyPivot'],
};

export function rigidFaunaDetails(
    source: Object3D,
    species: keyof typeof detailParents,
) {
    return {
        rigidParents: detailParents[species],
        rigidSource: source,
        smallPartsOnly: true,
    };
}

/** An opaque standard mesh whose whole geometry is drawn as authored. */
export function rigidFaunaPart(object: Object3D) {
    if (
        !(object instanceof Mesh) ||
        object.type !== 'Mesh' ||
        !object.matrixAutoUpdate ||
        !object.visible ||
        object.castShadow ||
        object.children.length > 0 ||
        !hasRigidFaunaRenderCallbacks(object) ||
        !(object.material instanceof MeshStandardMaterial) ||
        object.material.type !== 'MeshStandardMaterial' ||
        object.material.transparent
    )
        return undefined;
    const geometry = object.geometry;
    if (
        !geometry.getAttribute('position') ||
        geometry.groups.length > 0 ||
        Object.keys(geometry.morphAttributes).length > 0 ||
        Object.values(geometry.attributes).some(
            (attribute) => !(attribute instanceof BufferAttribute),
        ) ||
        geometry.drawRange.start !== 0 ||
        (geometry.drawRange.count !== Infinity &&
            geometry.drawRange.count !==
                (geometry.index?.count ??
                    geometry.getAttribute('position').count))
    )
        return undefined;
    return { mesh: object, material: object.material };
}

function rigidSource(object: Object3D) {
    const part = rigidFaunaPart(object);
    if (!part) return undefined;
    const { mesh, material } = part;
    const signature = getGardenMaterialSignature(material);
    if (!signature) return undefined;
    mesh.updateMatrix();
    // Keep mirrored primitives on their authored winding/culling path.
    const determinant = mesh.matrix.determinant();
    if (!Number.isFinite(determinant) || determinant <= 0) return undefined;
    return {
        mesh,
        material,
        key: [
            signature,
            meshGeometryLayoutSignature(mesh.geometry),
            mesh.castShadow,
            mesh.receiveShadow,
            mesh.renderOrder,
            mesh.layers.mask,
        ].join('|'),
    };
}

type RigidSource = NonNullable<ReturnType<typeof rigidSource>>;

function acquireGeometry(
    source: Object3D,
    parent: Object3D,
    parts: RigidSource[],
    smallPartsOnly: boolean,
) {
    let entries = geometries.get(source);
    if (!entries) {
        entries = new Map();
        geometries.set(source, entries);
    }
    const key = JSON.stringify([
        parent.name,
        smallPartsOnly,
        parts[0]?.key,
        parts.map(({ mesh }) => [
            mesh.geometry.uuid,
            mesh.geometry.index?.version,
            Object.values(mesh.geometry.attributes).map((attribute) =>
                attribute instanceof BufferAttribute
                    ? attribute.version
                    : undefined,
            ),
            mesh.matrix.elements,
        ]),
    ]);
    let entry = entries.get(key);
    if (!entry) {
        const copies: BufferGeometry[] = [];
        const bounds = new Sphere().makeEmpty();
        try {
            for (const { mesh } of parts) {
                copies.push(mesh.geometry.clone().applyMatrix4(mesh.matrix));
                if (!mesh.geometry.boundingSphere)
                    mesh.geometry.computeBoundingSphere();
                const sphere = mesh.geometry.boundingSphere?.clone();
                if (sphere) {
                    sphere.radius *= faunaCullingBoundsScale;
                    bounds.union(sphere.applyMatrix4(mesh.matrix));
                }
            }
            const geometry = mergeGeometries(copies);
            if (!geometry) return undefined;
            // Tiny parts never had cheaper LODs. Keep their combined mesh
            // out of simplification even if it crosses the triangle limit.
            if (!smallPartsOnly) {
                for (const { mesh } of parts) {
                    inheritModelLodRadius(
                        geometry,
                        mesh.geometry,
                        mesh.matrix.getMaxScaleOnAxis(),
                    );
                }
            }
            geometry.name = `FaunaRigidGeometry:${parent.name}`;
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
            entry = { geometry, bounds, users: 0 };
            entries.set(key, entry);
        } finally {
            for (const geometry of copies) geometry.dispose();
        }
    }
    const leased = entry;
    const owner = entries;
    leased.users += 1;
    let released = false;
    return {
        geometry: leased.geometry,
        bounds: leased.bounds,
        release() {
            if (released) return;
            released = true;
            leased.users -= 1;
            if (leased.users > 0) return;
            if (owner.get(key) === leased) owner.delete(key);
            leased.geometry.dispose();
            if (owner.size === 0) geometries.delete(source);
        },
    };
}

/**
 * Opt-in only for known rigid siblings under the same animated pivot.
 * These actors use the separate projected shadow batch. Primary shadow-map
 * casters retain their authored transform/rasterization path.
 * Logical nodes remain available to rig/pose readers; articulation parents,
 * unsupported primitives, transparent sorting and source asset owners stay intact.
 */
export function acquireRigidFaunaBatches(
    root: Object3D,
    source: Object3D,
    parentNames: readonly string[],
    markRendered: () => void,
    smallPartsOnly = false,
) {
    const batches: Mesh[] = [];
    const cleanups: (() => void)[] = [];
    let released = false;
    const release = () => {
        if (released) return;
        released = true;
        for (const cleanup of cleanups.reverse()) cleanup();
    };
    try {
        for (const name of parentNames) {
            const parent = root.getObjectByName(name);
            if (!parent) continue;
            const groups = new Map<string, RigidSource[]>();
            for (const object of parent.children) {
                if (
                    smallPartsOnly &&
                    object instanceof Mesh &&
                    canGenerateModelLod(object.geometry)
                )
                    continue;
                const part = rigidSource(object);
                if (!part) continue;
                const group = groups.get(part.key);
                if (group) group.push(part);
                else groups.set(part.key, [part]);
            }
            for (const parts of groups.values()) {
                const first = parts[0];
                if (!first || parts.length < 2) continue;
                const lease = acquireGeometry(
                    source,
                    parent,
                    parts,
                    smallPartsOnly,
                );
                if (!lease) continue;
                const batch = Object.assign(
                    new Mesh(lease.geometry, first.material),
                    {
                        boundingSphere: lease.bounds.clone(),
                    },
                );
                batch.name = `FaunaRigidBatch:${batches.length}`;
                batch.castShadow = first.mesh.castShadow;
                batch.receiveShadow = first.mesh.receiveShadow;
                batch.renderOrder = first.mesh.renderOrder;
                batch.layers.mask = first.mesh.layers.mask;
                batch.onBeforeRender = markRendered;
                const originals = parts.map(({ mesh }) => ({
                    mesh,
                    visible: mesh.visible,
                    raycast: mesh.raycast,
                }));
                for (const { mesh } of originals) {
                    mesh.visible = false;
                    mesh.raycast = () => undefined;
                }
                parent.add(batch);
                batches.push(batch);
                cleanups.push(() => {
                    batch.removeFromParent();
                    for (const original of originals) {
                        original.mesh.visible = original.visible;
                        original.mesh.raycast = original.raycast;
                    }
                    lease.release();
                });
            }
        }
    } catch (error) {
        release();
        throw error;
    }
    return { batches, release };
}
