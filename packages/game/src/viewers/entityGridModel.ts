import {
    Group,
    type JSONMeta,
    Mesh,
    MeshStandardMaterial,
    ObjectLoader,
} from 'three';
import {
    type PackedMeshGeometry,
    packOwnedMeshGeometry,
    unpackMeshGeometry,
} from '../scene/compiler/meshBuffers';

/** Transfer geometry as typed arrays, without expanding it into Three's JSON. */
export function packGridModel(scene: Group) {
    const meta: JSONMeta = {
        geometries: {},
        materials: {},
        textures: {},
        images: {},
        shapes: {},
        skeletons: {},
        animations: {},
        nodes: {},
    };
    const geometry = new Map<string, PackedMeshGeometry>();
    const colors = new Map<string, number[]>();
    scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const { geometry: source, material } = node;
        if (
            !(material instanceof MeshStandardMaterial) ||
            source.groups.length ||
            node.morphTargetInfluences ||
            'isInstancedMesh' in node
        ) {
            throw new Error('Unsupported grid mesh');
        }
        if (!geometry.has(source.uuid)) {
            meta.geometries[source.uuid] = {
                uuid: source.uuid,
                type: source.type,
                name: source.name,
                userData: source.userData,
            };
            geometry.set(source.uuid, packOwnedMeshGeometry(source));
        }
        // Three serializes colors via 8-bit hex. Keep the original linear values.
        colors.set(material.uuid, [
            ...material.color.toArray(),
            ...material.emissive.toArray(),
        ]);
    });
    const object = scene.toJSON(meta).object;
    return {
        object,
        geometry,
        colors,
        materials: Object.values(meta.materials),
        attributes: meta.geometries,
    };
}

export type GridModel = ReturnType<typeof packGridModel>;

export function unpackGridModel(model: GridModel) {
    const loader = new ObjectLoader();
    const geometries = Object.fromEntries(
        Array.from(model.geometry, ([id, packet]) => {
            const geometry = unpackMeshGeometry(packet);
            geometry.name = model.attributes[id].name ?? '';
            geometry.userData = model.attributes[id].userData ?? {};
            return [id, geometry];
        }),
    );
    const materials = loader.parseMaterials(model.materials, {});
    for (const [id, colors] of model.colors) {
        const material = materials[id];
        if (material instanceof MeshStandardMaterial) {
            material.color.fromArray(colors);
            material.emissive.fromArray(colors, 3);
        }
    }
    const scene = loader.parseObject(
        model.object,
        geometries,
        materials,
        {},
        {},
    );
    if (!(scene instanceof Group)) throw new Error('Invalid grid model');
    scene.updateMatrixWorld(true);
    return scene;
}
