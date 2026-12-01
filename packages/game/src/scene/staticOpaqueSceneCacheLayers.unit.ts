import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BoxGeometry,
    Group,
    InstancedMesh,
    type Material,
    Mesh,
    MeshStandardMaterial,
    PlaneGeometry,
    Scene,
    ShaderMaterial,
} from 'three';
import {
    countBoundaryLayerChanges,
    resolveLayerState,
    type StaticOpaqueSceneCacheGroup,
    StaticOpaqueSceneCacheRegistry,
} from './StaticOpaqueSceneCache';

function createBoundary(group: StaticOpaqueSceneCacheGroup, scene: Scene) {
    const root = new Group();
    const mesh = new Mesh<BoxGeometry, Material>(
        new BoxGeometry(),
        new MeshStandardMaterial(),
    );
    root.add(mesh);
    scene.add(root);
    return {
        entry: {
            contentKey: mesh.uuid,
            group,
            instanceCount: 1,
            root,
            submissionCount: 1,
            triangleCount: 12,
        },
        mesh,
    };
}

function createLayeredScene() {
    let invalidations = 0;
    const registry = new StaticOpaqueSceneCacheRegistry(() => {
        invalidations += 1;
    });
    const scene = new Scene();
    const terrain = createBoundary('base-terrain', scene);
    const props = createBoundary('static-props', scene);
    registry.setBoundary(Symbol('terrain'), terrain.entry);
    registry.setBoundary(Symbol('props'), props.entry);
    return {
        invalidations: () => invalidations,
        props,
        registry,
        terrain,
    };
}

describe('layered static opaque scene cache', () => {
    it('counts the submitted geometry as terrain switches from an instanced fallback to a merged surface', () => {
        const registry = new StaticOpaqueSceneCacheRegistry(() => {});
        const { entry, mesh } = createBoundary('base-terrain', new Scene());
        entry.root.remove(mesh);
        const fallback = new InstancedMesh(mesh.geometry, mesh.material, 25);
        entry.root.add(fallback);
        registry.setBoundary(Symbol(), {
            ...entry,
            measureMeshCounts: true,
            triangleCount: 300,
        });
        assert.equal(registry.getSnapshot().triangleCount, 300);
        entry.root.remove(fallback);
        entry.root.add(new Mesh(new PlaneGeometry(5, 5), mesh.material));
        registry.markContentDirty();
        assert.equal(registry.getSnapshot().triangleCount, 2);
        assert.equal(registry.getSnapshot().submissionCount, 1);
    });
    it('refreshes replaced compiler renderables once after all committed handoffs', () => {
        const { registry, props, invalidations } = createLayeredScene();
        const before = registry.getSnapshot();
        const replaced = new Mesh(
            new BoxGeometry(),
            new MeshStandardMaterial(),
        );
        props.entry.root.remove(props.mesh);
        props.entry.root.add(replaced);
        const requests = invalidations();
        registry.markContentDirty();
        registry.markContentDirty();
        registry.markContentDirty();
        assert.equal(invalidations(), requests + 1);
        const after = registry.getSnapshot();
        assert.equal(
            invalidations(),
            requests + 1,
            'reading the committed snapshot must not request another frame',
        );
        assert.equal(after.revision, before.revision + 1);
        assert.equal(after.renderables.includes(props.mesh), false);
        assert.equal(after.renderables.includes(replaced), true);
        assert.equal(
            after.boundaries.find(({ root }) => root === props.entry.root),
            props.entry,
        );
        assert.equal(registry.getSnapshot(), after);
    });
    it('caches every eligible layer', () => {
        const { registry } = createLayeredScene();
        const snapshot = registry.getSnapshot();
        assert.equal(snapshot.boundaries.length, 2);
        assert.equal(snapshot.liveBoundaries.length, 0);
        assert.equal(
            resolveLayerState(
                'base-terrain',
                snapshot.boundaries,
                snapshot.liveBoundaries,
                true,
            ),
            'cached',
        );
        assert.deepEqual(
            countBoundaryLayerChanges(
                snapshot.boundaries,
                snapshot.liveBoundaries,
            ),
            { becameCached: 0, becameLive: 0 },
        );
    });

    it('moves only the layer whose material stops being cacheable', () => {
        const { invalidations, props, registry, terrain } =
            createLayeredScene();
        const cachedMaterial = terrain.mesh.material;
        // Integrated rain, snow, and frost surfaces swap base ground to a
        // custom shader material, which the cache cannot replay.
        terrain.mesh.material = new ShaderMaterial();

        const before = registry.getSnapshot();
        assert.deepEqual(
            countBoundaryLayerChanges(before.boundaries, before.liveBoundaries),
            { becameCached: 0, becameLive: 1 },
        );

        const invalidationsBefore = invalidations();
        registry.invalidate('layer-change');
        const during = registry.getSnapshot();
        assert.equal(invalidations(), invalidationsBefore + 1);
        assert.equal(during.lastInvalidationReason, 'layer-change');
        assert.deepEqual(
            during.boundaries.map((boundary) => boundary.root),
            [props.entry.root],
        );
        assert.deepEqual(
            during.liveBoundaries.map((boundary) => boundary.root),
            [terrain.entry.root],
        );
        assert.equal(
            resolveLayerState(
                'base-terrain',
                during.boundaries,
                during.liveBoundaries,
                true,
            ),
            'live',
        );
        assert.equal(
            resolveLayerState(
                'static-props',
                during.boundaries,
                during.liveBoundaries,
                true,
            ),
            'cached',
        );
        assert.deepEqual(
            countBoundaryLayerChanges(during.boundaries, during.liveBoundaries),
            { becameCached: 0, becameLive: 0 },
        );

        terrain.mesh.material = cachedMaterial;
        assert.deepEqual(
            countBoundaryLayerChanges(during.boundaries, during.liveBoundaries),
            { becameCached: 1, becameLive: 0 },
        );
        registry.invalidate('layer-change');
        const after = registry.getSnapshot();
        assert.equal(after.boundaries.length, 2);
        assert.equal(after.liveBoundaries.length, 0);
    });

    it('reports split, live, and absent layers', () => {
        const { registry, terrain } = createLayeredScene();
        const scene = terrain.entry.root.parent;
        assert.ok(scene instanceof Scene);
        const liveTerrain = createBoundary('base-terrain', scene);
        liveTerrain.mesh.material = new MeshStandardMaterial({
            opacity: 0.5,
            transparent: true,
        });
        registry.setBoundary(Symbol('live-terrain'), liveTerrain.entry);

        const snapshot = registry.getSnapshot();
        assert.equal(
            resolveLayerState(
                'base-terrain',
                snapshot.boundaries,
                snapshot.liveBoundaries,
                true,
            ),
            'mixed',
        );
        assert.equal(
            resolveLayerState(
                'base-terrain',
                snapshot.boundaries,
                snapshot.liveBoundaries,
                false,
            ),
            'live',
        );
        assert.equal(resolveLayerState('static-props', [], [], true), 'absent');
    });

    it('ignores live boundaries that were unmounted', () => {
        const { registry, terrain } = createLayeredScene();
        terrain.mesh.material = new ShaderMaterial();
        registry.invalidate('layer-change');
        terrain.entry.root.removeFromParent();
        terrain.mesh.material = new MeshStandardMaterial();

        const snapshot = registry.getSnapshot();
        assert.deepEqual(
            countBoundaryLayerChanges(
                snapshot.boundaries,
                snapshot.liveBoundaries,
            ),
            { becameCached: 0, becameLive: 0 },
        );
    });
});
