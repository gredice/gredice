import {
    type Camera,
    Color,
    InstancedMesh,
    Matrix4,
    Mesh,
    type Scene,
    Sphere,
    Vector3,
} from 'three';
import { readStaticRenderPacketCullingSource } from '../compiler/staticRenderPacketVisibility';

/** The diagnostic raster path uses flat, non-indexed triangles. The compiler
 * still owns the original meshes, instance matrices, and CPU picking. */
export function buildStaticPacketSnapshot(scene: Scene, camera: Camera) {
    const packets: number[] = [];
    const ranges: number[] = [];
    const spheres: number[] = [];
    const meshes: {
        mesh: Mesh;
        color: Color;
        instances: number;
        instancedMesh: InstancedMesh | undefined;
        length: number;
        start: number;
    }[] = [];
    const sphere = new Sphere();
    let slots = 0;
    let vertexCount = 0;
    let multiSourcePackets = 0;

    scene.traverseVisible((mesh) => {
        if (
            !(mesh instanceof Mesh) ||
            !mesh.name.startsWith('StaticRenderPacket:') ||
            mesh.name.includes(':fallback:') ||
            !camera.layers.test(mesh.layers) ||
            Array.isArray(mesh.material) ||
            !mesh.material.visible ||
            mesh.material.transparent ||
            mesh.material.alphaTest > 0
        ) {
            return;
        }
        const source = readStaticRenderPacketCullingSource(mesh);
        if (source && !source.aggregate) return;
        const { geometry, material } = mesh;
        const position = geometry.getAttribute('position');
        if (!position) return;
        const start = geometry.drawRange.start;
        const length = Math.min(
            (geometry.getIndex()?.count ?? position.count) - start,
            geometry.drawRange.count,
        );
        const instancedMesh =
            mesh instanceof InstancedMesh && (!source || source.native)
                ? mesh
                : undefined;
        const instances = instancedMesh?.count ?? 1;
        if (length <= 0 || instances <= 0) return;

        const sphereFirst = spheres.length / 4;
        const rangeFirst = ranges.length / 4;
        const appendSphere = (local: Sphere) => {
            sphere.copy(local).applyMatrix4(mesh.matrixWorld);
            spheres.push(
                sphere.center.x,
                sphere.center.y,
                sphere.center.z,
                sphere.radius,
            );
        };
        if (mesh.frustumCulled && source && source.groups.length <= 32) {
            for (const local of source.groups) appendSphere(local);
            const multiplier = source.native ? length : 1;
            for (const range of source.ranges) {
                ranges.push(
                    vertexCount + range.start * multiplier,
                    range.count * multiplier,
                    range.group,
                    0,
                );
            }
            multiSourcePackets++;
        } else if (mesh.frustumCulled) {
            if (mesh instanceof InstancedMesh) {
                if (!mesh.boundingSphere) mesh.computeBoundingSphere();
                if (mesh.boundingSphere) appendSphere(mesh.boundingSphere);
            } else {
                if (!geometry.boundingSphere) geometry.computeBoundingSphere();
                if (geometry.boundingSphere)
                    appendSphere(geometry.boundingSphere);
            }
        }

        const rangeCount = ranges.length / 4 - rangeFirst;
        const count = length * instances;
        packets.push(
            sphereFirst,
            spheres.length / 4 - sphereFirst,
            rangeFirst,
            rangeCount,
            slots,
            vertexCount,
            count,
            Number(mesh.castShadow),
        );
        const color =
            'color' in material && material.color instanceof Color
                ? material.color
                : new Color(0x9ca486);
        meshes.push({ mesh, color, instances, instancedMesh, length, start });
        slots += rangeCount + 1;
        vertexCount += count;
    });

    if (slots === 0) return;
    // Bound the diagnostic upload before expanding native instance geometry.
    const stride = 7;
    const bytes = vertexCount * stride * Float32Array.BYTES_PER_ELEMENT;
    if (bytes > 64 * 1024 * 1024) {
        throw new Error('Static packet preview exceeds the vertex budget');
    }
    const vertices = new Float32Array(vertexCount * stride);
    const transform = new Matrix4();
    const local = new Matrix4();
    const point = new Vector3();
    let offset = 0;

    for (const {
        mesh,
        color,
        instances,
        instancedMesh,
        length,
        start,
    } of meshes) {
        const position = mesh.geometry.getAttribute('position');
        const index = mesh.geometry.getIndex();
        const receivesShadow = Number(mesh.receiveShadow);
        for (let instance = 0; instance < instances; instance++) {
            transform.copy(mesh.matrixWorld);
            if (instancedMesh) {
                instancedMesh.getMatrixAt(instance, local);
                transform.multiply(local);
            }
            for (let i = start; i < start + length; i++) {
                point
                    .fromBufferAttribute(position, index ? index.getX(i) : i)
                    .applyMatrix4(transform);
                vertices[offset++] = point.x;
                vertices[offset++] = point.y;
                vertices[offset++] = point.z;
                vertices[offset++] = color.r;
                vertices[offset++] = color.g;
                vertices[offset++] = color.b;
                vertices[offset++] = receivesShadow;
            }
        }
    }

    return {
        packets: new Uint32Array(packets),
        spheres: new Float32Array(spheres),
        ranges: new Uint32Array(ranges),
        slots,
        vertices,
        multiSourcePackets,
    };
}
