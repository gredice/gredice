import {
    ArrayCamera,
    Box3,
    type BufferAttribute,
    type BufferGeometry,
    type Camera,
    Euler,
    Frustum,
    type FrustumArray,
    InstancedBufferAttribute,
    InstancedInterleavedBuffer,
    InstancedMesh,
    type InterleavedBufferAttribute,
    type Intersection,
    type Material,
    Matrix4,
    Mesh,
    type Object3D,
    Quaternion,
    type Raycaster,
    Sphere,
    Vector3,
    type WebGLRenderer,
} from 'three';
import { writeMeshInstanceMatrices } from '../../entities/chunkedMeshGeometry';
import type { StaticRenderPacket } from './staticRenderPackets';

type DrawRange = { start: number; count: number };
type PacketRange = DrawRange & {
    group: number;
    positionStart: number;
    positionCount: number;
};
type RangeOwner = { geometry: BufferGeometry; range: DrawRange };
type RangeStack = {
    depth: number;
    entries: { owner: RangeOwner; range: DrawRange }[];
};

class InstanceCountScopes {
    private readonly stacks = new WeakMap<InstancedMesh, number[]>();
    private readonly active = new Set<InstancedMesh>();
    private readonly scopes: Map<InstancedMesh, number>[] = [];
    private depth = 0;

    begin() {
        const scope =
            this.scopes[this.depth] ?? new Map<InstancedMesh, number>();
        this.scopes[this.depth++] = scope;
        scope.clear();
    }
    enter(mesh: InstancedMesh, count: number) {
        const stack = this.stacks.get(mesh) ?? [];
        this.stacks.set(mesh, stack);
        const scope = this.scopes[this.depth - 1];
        if (scope && !scope.has(mesh)) scope.set(mesh, stack.length);
        stack.push(mesh.count);
        mesh.count = count;
        this.active.add(mesh);
    }
    leave(mesh: InstancedMesh) {
        const stack = this.stacks.get(mesh);
        if (stack?.length) this.restore(mesh, stack.length - 1);
    }
    private restore(mesh: InstancedMesh, depth: number) {
        const stack = this.stacks.get(mesh);
        if (!stack) return;
        while (stack.length > depth) mesh.count = stack.pop() ?? mesh.count;
        if (stack.length === 0) this.active.delete(mesh);
    }
    end() {
        const scope = this.scopes[--this.depth];
        for (const [mesh, depth] of scope) this.restore(mesh, depth);
        scope.clear();
    }
    restoreAll() {
        for (const mesh of this.active) this.restore(mesh, 0);
    }
}

/** Morph bounds and partial authored ranges retain the pre-stock path. */
export function supportsStaticPacketVisibility(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');
    return Boolean(
        position &&
            Object.values(geometry.morphAttributes).every(
                (attributes) => attributes.length === 0,
            ) &&
            geometry.drawRange.start === 0 &&
            geometry.drawRange.count >=
                (geometry.index?.count ?? position.count),
    );
}

/** Shared buffers need their original range restored even when a draw throws. */
export class StaticRenderPacketDrawRanges {
    private readonly instanceCounts = new InstanceCountScopes();
    private readonly fullRanges = new WeakMap<BufferGeometry, DrawRange>();
    private readonly stacks = new WeakMap<BufferGeometry, RangeStack>();
    private readonly activeGeometries = new Set<BufferGeometry>();
    private readonly scopes: Map<BufferGeometry, number>[] = [];
    private depth = 0;
    private readonly cameraModes: boolean[] = [];

    get allowsRangeCoalescing() {
        return this.cameraModes[this.depth - 1] ?? true;
    }
    enterInstances(mesh: InstancedMesh, count: number) {
        this.instanceCounts.enter(mesh, count);
    }
    leaveInstances(mesh: InstancedMesh) {
        this.instanceCounts.leave(mesh);
    }
    private preparation:
        | ((scene: Object3D, camera: Camera) => void)
        | undefined;

    prepareRender(scene: Object3D, camera: Camera) {
        // Nested capture/outline renders keep their range scope, but must not
        // mutate Three's outer render state with a compile traversal.
        if (this.depth === 1) this.preparation?.(scene, camera);
    }

    registerPreparation(callback: (scene: Object3D, camera: Camera) => void) {
        this.preparation = callback;
        return () => {
            if (this.preparation === callback) this.preparation = undefined;
        };
    }

    enter(owner: RangeOwner) {
        const geometry = owner.geometry;
        if (!this.fullRanges.has(geometry))
            this.fullRanges.set(geometry, { ...geometry.drawRange });
        let stack = this.stacks.get(geometry);
        if (!stack) {
            stack = { depth: 0, entries: [] };
            this.stacks.set(geometry, stack);
        }
        const scope = this.scopes[this.depth - 1];
        if (scope && !scope.has(geometry)) scope.set(geometry, stack.depth);
        // Snapshot the selected span: nested draws can select another camera's
        // span on the same mesh. Reuse entries after their stack frame exits.
        let entry = stack.entries[stack.depth++];
        if (!entry) {
            entry = { owner, range: { ...owner.range } };
            stack.entries.push(entry);
        } else {
            entry.owner = owner;
            entry.range.start = owner.range.start;
            entry.range.count = owner.range.count;
        }
        this.activeGeometries.add(geometry);
        geometry.setDrawRange(owner.range.start, owner.range.count);
    }

    leave(owner: RangeOwner) {
        const stack = this.stacks.get(owner.geometry);
        if (!stack || stack.entries[stack.depth - 1]?.owner !== owner) return;
        stack.depth--;
        this.restore(owner.geometry, stack);
    }

    private restore(geometry: BufferGeometry, stack: RangeStack) {
        const range =
            stack.entries[stack.depth - 1]?.range ??
            this.fullRanges.get(geometry);
        if (range) geometry.setDrawRange(range.start, range.count);
        if (stack.depth === 0) this.activeGeometries.delete(geometry);
    }

    beginRender(camera?: Camera) {
        this.instanceCounts.begin();
        let scope = this.scopes[this.depth];
        if (!scope) {
            scope = new Map();
            this.scopes[this.depth] = scope;
        }
        scope.clear();
        this.cameraModes[this.depth] = camera
            ? !(camera instanceof ArrayCamera)
            : this.allowsRangeCoalescing;
        this.depth++;
    }

    endRender() {
        this.instanceCounts.end();
        const scope = this.scopes[--this.depth];
        for (const [geometry, depth] of scope) {
            const stack = this.stacks.get(geometry);
            if (!stack) continue;
            stack.depth = depth;
            this.restore(geometry, stack);
        }
        scope.clear();
    }

    render<T>(callback: () => T): T {
        this.beginRender();
        try {
            return callback();
        } finally {
            this.endRender();
        }
    }

    restoreAll() {
        this.instanceCounts.restoreAll();
        for (const geometry of this.activeGeometries) {
            const stack = this.stacks.get(geometry);
            if (!stack) continue;
            stack.depth = 0;
            this.restore(geometry, stack);
        }
    }
}

type GuardedRenderer = Pick<WebGLRenderer, 'render'>;
const rendererGuards = new WeakMap<
    GuardedRenderer,
    {
        original: WebGLRenderer['render'];
        guarded: WebGLRenderer['render'];
        users: Map<StaticRenderPacketDrawRanges, number>;
        owners: StaticRenderPacketDrawRanges[];
    }
>();

/** Commit-owned renderer guard; borrowed renderer and resources stay owned. */
export function guardStaticRenderPacketDrawRanges(
    renderer: GuardedRenderer,
    ranges: StaticRenderPacketDrawRanges,
) {
    let entry = rendererGuards.get(renderer);
    if (!entry) {
        const original = renderer.render;
        const users = new Map<StaticRenderPacketDrawRanges, number>();
        const state = { original, users, owners: [ranges], guarded: original };
        const guarded: WebGLRenderer['render'] = (...args) => {
            const owners = state.owners;
            for (const owner of owners) owner.beginRender(args[1]);
            try {
                for (const owner of owners) owner.prepareRender(...args);
                return original.apply(renderer, args);
            } finally {
                for (let index = owners.length - 1; index >= 0; index--)
                    owners[index].endRender();
            }
        };
        state.guarded = guarded;
        entry = state;
        rendererGuards.set(renderer, entry);
        renderer.render = guarded;
    }
    const lease = entry;
    lease.users.set(ranges, (lease.users.get(ranges) ?? 0) + 1);
    lease.owners = [...lease.users.keys()];
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const count = lease.users.get(ranges) ?? 0;
        if (count > 1) lease.users.set(ranges, count - 1);
        else {
            ranges.restoreAll();
            lease.users.delete(ranges);
        }
        lease.owners = [...lease.users.keys()];
        if (lease.users.size > 0) return;
        if (renderer.render === lease.guarded) renderer.render = lease.original;
        if (rendererGuards.get(renderer) === lease)
            rendererGuards.delete(renderer);
    };
}

function sphereFromPositionRanges(
    position: BufferAttribute | InterleavedBufferAttribute,
    ranges: readonly Pick<PacketRange, 'positionStart' | 'positionCount'>[],
) {
    const box = new Box3();
    const vertex = new Vector3();
    for (const range of ranges)
        for (
            let index = range.positionStart;
            index < range.positionStart + range.positionCount;
            index++
        )
            box.expandByPoint(vertex.fromBufferAttribute(position, index));
    const sphere = new Sphere();
    box.getCenter(sphere.center);
    let radiusSquared = 0;
    for (const range of ranges)
        for (
            let index = range.positionStart;
            index < range.positionStart + range.positionCount;
            index++
        )
            radiusSquared = Math.max(
                radiusSquared,
                sphere.center.distanceToSquared(
                    vertex.fromBufferAttribute(position, index),
                ),
            );
    sphere.radius = Math.sqrt(radiusSquared);
    return sphere;
}

/** Matches InstancedMesh's Float32 matrix upload and ordered sphere unions. */
function originalInstancedSphere(
    contribution: StaticRenderPacket['contributions'][number],
) {
    const geometry = contribution.fallbackGeometry ?? contribution.geometry;
    const position = geometry.getAttribute('position');
    const sourceSphere =
        geometry.boundingSphere ??
        sphereFromPositionRanges(position, [
            { positionStart: 0, positionCount: position.count },
        ]);
    const result = new Sphere().makeEmpty();
    const root = new Matrix4();
    const local = new Matrix4();
    const matrix = new Matrix4();
    const rounded = new Float32Array(16);
    const center = new Vector3();
    const axis = new Vector3(0, 1, 0);
    const unit = new Vector3(1, 1, 1);
    const quaternion = new Quaternion();
    const instanceSphere = new Sphere();
    const scale = contribution.scale;
    local.compose(
        new Vector3(...contribution.localTransform.position),
        new Quaternion().setFromEuler(
            new Euler(...contribution.localTransform.rotation),
        ),
        Array.isArray(scale)
            ? new Vector3(...scale)
            : new Vector3(scale ?? 1, scale ?? 1, scale ?? 1),
    );
    for (const instance of contribution.instances) {
        root.compose(
            center.fromArray(instance.position),
            quaternion.setFromAxisAngle(
                axis,
                (instance.rotation * Math.PI) / 2,
            ),
            unit,
        );
        matrix.multiplyMatrices(root, local).toArray(rounded);
        matrix.fromArray(rounded);
        result.union(instanceSphere.copy(sourceSphere).applyMatrix4(matrix));
    }
    return result;
}

type Visibility = {
    all: boolean;
    values: Uint8Array;
    matrix: Matrix4;
    planes: Float64Array;
    counts?: Float64Array;
    countsReady: boolean;
};

// Cameras are borrowed. Cache only their current matrices, with no frame-loop
// subscription or GPU resource; moving lights (including cube faces) refresh it.
const cameraFrusta = new WeakMap<
    Camera,
    {
        projection: Matrix4;
        inverse: Matrix4;
        reversedDepth: boolean;
        coordinateSystem: Camera['coordinateSystem'];
        frustum: Frustum;
        matrix: Matrix4;
    }
>();

function cameraFrustum(camera: Camera) {
    let entry = cameraFrusta.get(camera);
    if (!entry) {
        entry = {
            projection: new Matrix4(),
            inverse: new Matrix4(),
            reversedDepth: camera.reversedDepth,
            coordinateSystem: camera.coordinateSystem,
            frustum: new Frustum(),
            matrix: new Matrix4(),
        };
        // Force the first calculation even for identity cameras.
        entry.projection.elements.fill(Number.NaN);
        cameraFrusta.set(camera, entry);
    }
    if (
        !entry.projection.equals(camera.projectionMatrix) ||
        !entry.inverse.equals(camera.matrixWorldInverse) ||
        entry.reversedDepth !== camera.reversedDepth ||
        entry.coordinateSystem !== camera.coordinateSystem
    ) {
        entry.projection.copy(camera.projectionMatrix);
        entry.inverse.copy(camera.matrixWorldInverse);
        entry.reversedDepth = camera.reversedDepth;
        entry.coordinateSystem = camera.coordinateSystem;
        entry.frustum.setFromProjectionMatrix(
            entry.matrix.multiplyMatrices(entry.projection, entry.inverse),
            camera.coordinateSystem,
            camera.reversedDepth,
        );
    }
    return entry.frustum;
}

class PacketVisibility {
    private readonly entries = new WeakMap<
        Frustum | FrustumArray,
        Visibility
    >();
    private lastFrustum: Frustum | FrustumArray | undefined;
    private lastVisibility: Visibility | undefined;
    private readonly worldSphere = new Sphere();

    constructor(
        readonly groups: readonly Sphere[],
        readonly ranges: readonly PacketRange[],
    ) {}

    drawCount(index: number, camera: Camera, matrix: Matrix4) {
        return this.drawCountForVisibility(
            index,
            this.read(cameraFrustum(camera), matrix),
        );
    }

    drawCountForVisibility(index: number, entry: Visibility) {
        entry.counts ??= new Float64Array(this.ranges.length);
        const counts = entry.counts;
        if (!entry.countsReady) {
            // Preserve source order and never cross an invisible or empty range.
            // Only the first source in a visible run submits the combined span.
            let leader = -1;
            let end = -1;
            for (let index = 0; index < this.ranges.length; index++) {
                const range = this.ranges[index];
                counts[index] = 0;
                if (!entry.values[range.group] || range.count === 0) {
                    leader = -1;
                    end = -1;
                    continue;
                }
                if (leader >= 0 && range.start === end)
                    counts[leader] += range.count;
                else {
                    leader = index;
                    counts[index] = range.count;
                }
                end = range.start + range.count;
            }
            entry.countsReady = true;
        }
        return counts[index];
    }

    read(frustum: Frustum | FrustumArray, matrix: Matrix4) {
        let entry = this.lastVisibility;
        if (this.lastFrustum !== frustum || !entry) {
            entry = this.entries.get(frustum);
            if (!entry) {
                entry = {
                    all: false,
                    values: new Uint8Array(this.groups.length),
                    matrix: new Matrix4(),
                    planes: new Float64Array(24).fill(Number.NaN),
                    countsReady: false,
                };
                this.entries.set(frustum, entry);
            }
            this.lastFrustum = frustum;
            this.lastVisibility = entry;
        }

        // Most requests come from consecutive siblings sharing the current
        // visibility. Snapshot the planes only when the frustum moves.
        // Stereo still evaluates the union because either eye may move.
        if ('planes' in frustum) {
            const planes = frustum.planes;
            const cached = entry.planes;
            let index = 0;
            for (; index < planes.length; index++) {
                const { normal, constant } = planes[index];
                const offset = index * 4;
                if (
                    cached[offset] !== normal.x ||
                    cached[offset + 1] !== normal.y ||
                    cached[offset + 2] !== normal.z ||
                    cached[offset + 3] !== constant
                ) {
                    break;
                }
            }

            if (index === planes.length && entry.matrix.equals(matrix)) {
                return entry;
            }
            for (; index < planes.length; index++) {
                const { normal, constant } = planes[index];
                const offset = index * 4;
                cached[offset] = normal.x;
                cached[offset + 1] = normal.y;
                cached[offset + 2] = normal.z;
                cached[offset + 3] = constant;
            }
        }
        entry.countsReady = false;
        entry.matrix.copy(matrix);
        entry.all = true;
        const scale = matrix.getMaxScaleOnAxis();
        for (let index = 0; index < this.groups.length; index++) {
            const group = this.groups[index];
            this.worldSphere.center.copy(group.center).applyMatrix4(matrix);
            this.worldSphere.radius = group.radius * scale;
            const visible = frustum.intersectsSphere(this.worldSphere);
            entry.values[index] = visible ? 1 : 0;
            entry.all &&= visible;
        }
        return entry;
    }
}

/**
 * Full-visible packets keep one draw. Mixed visibility submits only the
 * original groups' existing compiled ranges, sharing the same GPU buffers.
 * Custom callbacks deliberately keep these meshes outside cache replay.
 */
export class StaticRenderPacketVisibilityMesh extends Mesh<
    BufferGeometry,
    Material
> {
    private presentationEnabled = true;
    private readonly drawOwner: RangeOwner;

    setPresentationEnabled(enabled: boolean) {
        this.presentationEnabled = enabled;
        this.visible = enabled;
    }
    constructor(
        geometry: BufferGeometry,
        material: StaticRenderPacket['material'],
        readonly range: DrawRange,
        readonly group: number | undefined,
        readonly visibility: PacketVisibility,
        private readonly ranges: StaticRenderPacketDrawRanges,
        private readonly rangeIndex?: number,
    ) {
        super(geometry, material);
        this.drawOwner = { geometry, range: { ...range } };
    }

    override intersectsFrustum(frustum: Frustum | FrustumArray) {
        if (this.range.count === 0) return false;
        const visible = this.visibility.read(frustum, this.matrixWorld);
        return this.group === undefined
            ? visible.all
            : !visible.all &&
                  visible.values[this.group] === 1 &&
                  (!this.ranges.allowsRangeCoalescing ||
                      this.rangeIndex === undefined ||
                      !('planes' in frustum) ||
                      this.visibility.drawCountForVisibility(
                          this.rangeIndex,
                          visible,
                      ) > 0);
    }

    override raycast(raycaster: Raycaster, intersections: Intersection[]) {
        // Whole-scene occlusion queries must intersect each source range once,
        // including sources outside the current render camera's frustum.
        if (
            !this.presentationEnabled ||
            this.group === undefined ||
            this.range.count === 0
        )
            return;
        this.ranges.enter(this);
        try {
            super.raycast(raycaster, intersections);
        } finally {
            this.ranges.leave(this);
        }
    }

    override onBeforeRender(
        _renderer?: WebGLRenderer,
        _scene?: Object3D,
        camera?: Camera,
    ) {
        this.drawOwner.range.count =
            camera &&
            this.rangeIndex !== undefined &&
            this.frustumCulled &&
            this.ranges.allowsRangeCoalescing &&
            !(camera instanceof ArrayCamera)
                ? this.visibility.drawCount(
                      this.rangeIndex,
                      camera,
                      this.matrixWorld,
                  )
                : this.range.count;
        this.ranges.enter(this.drawOwner);
    }

    override onAfterRender() {
        this.ranges.leave(this.drawOwner);
    }

    override onBeforeShadow(
        renderer?: WebGLRenderer,
        object?: Object3D,
        _camera?: Camera,
        shadowCamera?: Camera,
    ) {
        this.onBeforeRender(renderer, object, shadowCamera);
    }

    override onAfterShadow() {
        this.ranges.leave(this.drawOwner);
    }
}

/** Baked stock positions use one identity instance, retaining their authored shader variant. */
export class StaticRenderPacketVisibilityInstancedMesh extends InstancedMesh<
    BufferGeometry,
    Material
> {
    private presentationEnabled = true;
    private readonly drawOwner: RangeOwner;

    setPresentationEnabled(enabled: boolean) {
        this.presentationEnabled = enabled;
        this.visible = enabled;
    }

    constructor(
        geometry: BufferGeometry,
        material: StaticRenderPacket['material'],
        readonly range: DrawRange,
        readonly group: number | undefined,
        readonly visibility: PacketVisibility,
        private readonly ranges: StaticRenderPacketDrawRanges,
        private readonly rangeIndex?: number,
    ) {
        super(geometry, material, 1);
        this.matrixAutoUpdate = false;
        this.drawOwner = { geometry, range: { ...range } };
    }

    override intersectsFrustum(frustum: Frustum | FrustumArray) {
        if (this.range.count === 0) return false;
        const visible = this.visibility.read(frustum, this.matrixWorld);
        return this.group === undefined
            ? visible.all
            : !visible.all &&
                  visible.values[this.group] === 1 &&
                  (!this.ranges.allowsRangeCoalescing ||
                      this.rangeIndex === undefined ||
                      !('planes' in frustum) ||
                      this.visibility.drawCountForVisibility(
                          this.rangeIndex,
                          visible,
                      ) > 0);
    }

    override raycast(raycaster: Raycaster, intersections: Intersection[]) {
        if (
            !this.presentationEnabled ||
            this.group === undefined ||
            this.range.count === 0
        )
            return;
        this.ranges.enter(this);
        try {
            // Geometry already contains every source transform. Preserve the
            // compiled range's face/UV semantics without a synthetic instanceId.
            Mesh.prototype.raycast.call(this, raycaster, intersections);
        } finally {
            this.ranges.leave(this);
        }
    }

    override onBeforeRender(
        _renderer?: WebGLRenderer,
        _scene?: Object3D,
        camera?: Camera,
    ) {
        this.drawOwner.range.count =
            camera &&
            this.rangeIndex !== undefined &&
            this.frustumCulled &&
            this.ranges.allowsRangeCoalescing &&
            !(camera instanceof ArrayCamera)
                ? this.visibility.drawCount(
                      this.rangeIndex,
                      camera,
                      this.matrixWorld,
                  )
                : this.range.count;
        this.ranges.enter(this.drawOwner);
    }

    override onAfterRender() {
        this.ranges.leave(this.drawOwner);
    }

    override onBeforeShadow(
        renderer?: WebGLRenderer,
        object?: Object3D,
        _camera?: Camera,
        shadowCamera?: Camera,
    ) {
        this.onBeforeRender(renderer, object, shadowCamera);
    }

    override onAfterShadow() {
        this.ranges.leave(this.drawOwner);
    }
}

/** Only our exact range callbacks are static; other custom callbacks fail closed. */
export function hasStaticRenderPacketVisibilityCallbacks(object: Object3D) {
    const prototype =
        object instanceof NativeStaticRenderPacketMesh
            ? NativeStaticRenderPacketMesh.prototype
            : object instanceof StaticRenderPacketVisibilityInstancedMesh
              ? StaticRenderPacketVisibilityInstancedMesh.prototype
              : object instanceof StaticRenderPacketVisibilityMesh
                ? StaticRenderPacketVisibilityMesh.prototype
                : undefined;
    return Boolean(
        prototype &&
            object.onBeforeRender === prototype.onBeforeRender &&
            object.onAfterRender === prototype.onAfterRender &&
            object.onBeforeShadow === prototype.onBeforeShadow &&
            object.onAfterShadow === prototype.onAfterShadow,
    );
}

export function createStaticRenderPacketVisibilityMeshes(
    packet: StaticRenderPacket,
    geometry: BufferGeometry,
    drawRanges: StaticRenderPacketDrawRanges,
    name: string,
    presentationEnabled = true,
) {
    const groups: Sphere[] = [];
    const groupKeys = new Map<string, number>();
    const ranges: PacketRange[] = [];
    const compiledGroups = new Map<number, PacketRange[]>();
    let positionStart = 0;
    let start = 0;
    for (const contribution of packet.contributions) {
        const groupKey =
            contribution.originalVisibilityGroup ?? contribution.id;
        let group = groupKeys.get(groupKey);
        if (group === undefined) {
            group = groups.length;
            groupKeys.set(groupKey, group);
            groups.push(new Sphere());
        }
        const vertices = contribution.geometry.getAttribute('position').count;
        const positionCount = vertices * contribution.instances.length;
        const count =
            (contribution.geometry.index?.count ?? vertices) *
            contribution.instances.length;
        const range = { start, count, positionStart, positionCount, group };
        ranges.push(range);
        if (contribution.originalVisibilityMode === 'compiled') {
            const old = compiledGroups.get(group);
            if (old) old.push(range);
            else compiledGroups.set(group, [range]);
        } else groups[group].copy(originalInstancedSphere(contribution));
        positionStart += positionCount;
        start += count;
    }
    const position = geometry.getAttribute('position');
    for (const [group, ranges] of compiledGroups)
        groups[group].copy(sphereFromPositionRanges(position, ranges));
    const visibility = new PacketVisibility(groups, ranges);
    const VisibilityMesh = packet.contributions.every(
        ({ originalVisibilityMode, sourceBoundsCulling }) =>
            sourceBoundsCulling && originalVisibilityMode === 'instanced',
    )
        ? StaticRenderPacketVisibilityInstancedMesh
        : StaticRenderPacketVisibilityMesh;
    const meshes = [
        new VisibilityMesh(
            geometry,
            packet.material,
            { start: 0, count: start },
            undefined,
            visibility,
            drawRanges,
        ),
        ...ranges.map(
            (range, index) =>
                new VisibilityMesh(
                    geometry,
                    packet.material,
                    range,
                    range.group,
                    visibility,
                    drawRanges,
                    index,
                ),
        ),
    ];
    for (const [index, mesh] of meshes.entries()) {
        mesh.name = index === 0 ? name : `${name}:visible-range:${index - 1}`;
        mesh.castShadow = packet.castShadow;
        mesh.receiveShadow = packet.receiveShadow;
        mesh.renderOrder = packet.renderOrder ?? 0;
        mesh.setPresentationEnabled(presentationEnabled);
    }
    return meshes;
}

/** Identical immutable sources can retain native instancing instead of baking vertices. */
export function supportsNativeStaticRenderPacket(packet: StaticRenderPacket) {
    const first = packet.contributions[0];
    if (!first || packet.contributions.length < 2) return false;
    const groups = new Set<string>();
    return packet.contributions.every((source) => {
        const group = source.originalVisibilityGroup ?? source.id;
        if (groups.has(group)) return false;
        groups.add(group);
        return (
            source.geometry === first.geometry &&
            source.sourceBoundsCulling &&
            source.originalVisibilityMode === 'instanced' &&
            supportsStaticPacketVisibility(source.geometry)
        );
    });
}

class NativeStaticRenderPacketMesh extends InstancedMesh<
    BufferGeometry,
    Material
> {
    constructor(
        geometry: BufferGeometry,
        material: Material,
        private readonly authoredCount: number,
        readonly group: number | undefined,
        readonly visibility: PacketVisibility,
        private readonly ranges: StaticRenderPacketDrawRanges,
    ) {
        super(geometry, material, authoredCount);
        this.matrixAutoUpdate = false;
    }
    override intersectsFrustum(frustum: Frustum | FrustumArray) {
        const visible = this.visibility.read(frustum, this.matrixWorld);
        return this.group === undefined
            ? visible.all
            : !visible.all &&
                  visible.values[this.group] === 1 &&
                  (!this.ranges.allowsRangeCoalescing ||
                      !('planes' in frustum) ||
                      this.visibility.drawCountForVisibility(
                          this.group,
                          visible,
                      ) > 0);
    }
    override raycast(raycaster: Raycaster, intersections: Intersection[]) {
        if (this.group === undefined) return;
        const count = this.count;
        this.count = this.authoredCount;
        try {
            super.raycast(raycaster, intersections);
        } finally {
            this.count = count;
        }
    }
    override onBeforeRender(
        _renderer?: WebGLRenderer,
        _scene?: Object3D,
        camera?: Camera,
    ) {
        const count =
            this.group !== undefined &&
            camera &&
            this.ranges.allowsRangeCoalescing &&
            !(camera instanceof ArrayCamera)
                ? this.visibility.drawCount(
                      this.group,
                      camera,
                      this.matrixWorld,
                  )
                : this.authoredCount;
        this.ranges.enterInstances(this, count);
    }
    override onAfterRender() {
        this.ranges.leaveInstances(this);
    }
    override onBeforeShadow(
        renderer?: WebGLRenderer,
        scene?: Object3D,
        _camera?: Camera,
        shadowCamera?: Camera,
    ) {
        this.onBeforeRender(renderer, scene, shadowCamera);
    }
    override onAfterShadow() {
        this.ranges.leaveInstances(this);
    }
}

/** Read the aggregate once. The source meshes retain their CPU picking ranges. */
export function readStaticRenderPacketCullingSource(object: Object3D) {
    if (
        object instanceof NativeStaticRenderPacketMesh ||
        object instanceof StaticRenderPacketVisibilityMesh ||
        object instanceof StaticRenderPacketVisibilityInstancedMesh
    ) {
        return {
            aggregate: object.group === undefined,
            groups: object.visibility.groups,
            ranges: object.visibility.ranges,
            native: object instanceof NativeStaticRenderPacketMesh,
        };
    }
}

function nativeInstanceMatrices(
    data: InstancedInterleavedBuffer,
    firstInstance: number,
    webgpu: boolean,
) {
    const attribute = new InstancedBufferAttribute(
        data.array.subarray(firstInstance * 16),
        16,
    );
    // WebGPU's instance node consumes a standalone matrix attribute and
    // chooses its own buffer representation. The shared CPU view lets
    // each visible span keep its original first instance.
    if (webgpu) return attribute;
    // InstancedMesh declares a plain attribute, while Three's binding/attribute
    // managers also support interleaved instance data. Keep its normal CPU view
    // for getMatrixAt/raycast and bind the same GPU buffer at this source offset.
    return Object.assign(attribute, {
        isInterleavedBufferAttribute: true,
        data,
        offset: firstInstance * 16,
    });
}

/** Borrow geometry/materials; one immutable matrix buffer serves all visible spans. */
export function createNativeStaticRenderPacketMeshes(
    packet: StaticRenderPacket,
    name: string,
    drawRanges = new StaticRenderPacketDrawRanges(),
    webgpu = false,
) {
    if (!supportsNativeStaticRenderPacket(packet))
        throw new Error(
            'Native packets require identical eligible source geometry',
        );
    const first = packet.contributions[0];
    if (!first) throw new Error('Empty native packet');
    let start = 0;
    const ranges = packet.contributions.map((source, group) => {
        const range = {
            start,
            count: source.instances.length,
            group,
            positionStart: 0,
            positionCount: 0,
        };
        start += range.count;
        return range;
    });
    const visibility = new PacketVisibility(
        packet.contributions.map(originalInstancedSphere),
        ranges,
    );
    const data = new InstancedInterleavedBuffer(
        new Float32Array(packet.instanceCount * 16),
        16,
        1,
    );
    const aggregate = new NativeStaticRenderPacketMesh(
        first.geometry,
        packet.material,
        packet.instanceCount,
        undefined,
        visibility,
        drawRanges,
    );
    aggregate.instanceMatrix = nativeInstanceMatrices(data, 0, webgpu);
    const originals = packet.contributions.map((source, index) => {
        const mesh = new NativeStaticRenderPacketMesh(
            source.geometry,
            packet.material,
            source.instances.length,
            index,
            visibility,
            drawRanges,
        );
        mesh.instanceMatrix = nativeInstanceMatrices(
            data,
            ranges[index].start,
            webgpu,
        );
        return mesh;
    });
    let offset = 0;
    for (const source of packet.contributions) {
        writeMeshInstanceMatrices(
            source.instances,
            source.localTransform,
            source.scale,
            (matrix, instance) =>
                aggregate.setMatrixAt(offset + instance, matrix),
        );
        offset += source.instances.length;
    }
    data.needsUpdate = true;
    const meshes = [aggregate, ...originals];
    for (const [index, mesh] of meshes.entries()) {
        mesh.name =
            index === 0
                ? `${name}:native-instances`
                : `${name}:visible-range:${index - 1}`;
        mesh.castShadow = packet.castShadow;
        mesh.receiveShadow = packet.receiveShadow;
        mesh.renderOrder = packet.renderOrder ?? 0;
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
    }
    return meshes;
}
