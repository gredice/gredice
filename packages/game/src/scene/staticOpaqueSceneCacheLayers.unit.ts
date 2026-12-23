import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BoxGeometry,
    type BufferGeometry,
    DirectionalLight,
    Fog,
    Group,
    InstancedMesh,
    type IUniform,
    type Material,
    Mesh,
    MeshStandardMaterial,
    PerspectiveCamera,
    PlaneGeometry,
    PointLight,
    Scene,
    ShaderLib,
    ShaderMaterial,
    SphereGeometry,
    Texture,
} from 'three';
import { applyGroundPatchMaterial } from '../entities/helpers/groundPatchMaterial';
import { getRainWetSheenColorUniform } from '../rain/rainWetSheen';
import { createLocalSnowCoverUniforms } from '../snow/localSnowCover';
import { CameraFrame } from '../spatial/cameraFrame';
import { createFrostSurfaceUniforms } from './cold/frostSurfaceShader';
import { createWeatherSurfaceMaterialWithInactiveShader } from './inactiveMaterialShader';
import { registerModelLodSource } from './modelLod/modelLod';
import { trackModelLodGroup } from './modelLod/modelLodGraph';
import { getModelLodGeometries } from './modelLodGeometries';
import {
    buildBoundaryRuntimeSignature,
    buildLightingSignature,
    countBoundaryLayerChanges,
    resolveLayerState,
    type StaticOpaqueSceneCacheGroup,
    StaticOpaqueSceneCacheRegistry,
} from './StaticOpaqueSceneCache';
import { countGeometryTriangles } from './weatherSurfaceGeometry';

function createWeatherGround({
    rain = true,
    snow = true,
    source = applyGroundPatchMaterial(new MeshStandardMaterial(), 'grass', {}),
} = {}) {
    const frost = createFrostSurfaceUniforms();
    const localSnow = createLocalSnowCoverUniforms();
    const snowAmount = { value: 0.5 };
    const wetness = { value: 0.75 };
    const material = createWeatherSurfaceMaterialWithInactiveShader(source, {
        frost,
        rain: {
            bounds: { max: [1, 1, 1], min: [0, 0, 0] },
            darkness: 1,
            enabled: rain,
            glossiness: 0.7,
            puddleStrengthUniform: { value: 0 },
            topSurfaceBias: 1.8,
            wetnessUniform: wetness,
        },
        snow: {
            amountUniform: snowAmount,
            color: '#f7f7ff',
            enabled: snow,
            lift: 0.01,
            localCover: { multiplier: 1, uniforms: localSnow },
            maxThickness: 0.1,
            noiseInfluence: 0.15,
            noiseScale: 0.2,
            slopeExponent: 2.4,
        },
    });
    return { frost, localSnow, material, snowAmount, wetness };
}

function createBoundary(
    group: StaticOpaqueSceneCacheGroup,
    scene: Scene,
    geometry: BufferGeometry = new BoxGeometry(),
) {
    const root = new Group();
    const mesh = new Mesh<BufferGeometry, Material>(
        geometry,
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
            triangleCount: countGeometryTriangles(geometry),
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
        scene,
        terrain,
    };
}

function createLitScene() {
    const scene = new Scene();
    const lamp = new PointLight('#ffdd99', 2);
    const post = new Group().add(lamp);
    const sun = new DirectionalLight('#ffffff', 3);
    scene.add(sun, post);
    const signature = () => {
        scene.updateMatrixWorld();
        return buildLightingSignature(scene);
    };
    return { lamp, post, scene, signature, sun };
}

describe('the light on a captured static scene', () => {
    it('ends the capture as soon as anything about it changes', () => {
        const { lamp, post, scene, signature, sun } = createLitScene();
        const changes = {
            brightness: () => lamp.intensity++,
            color: () => lamp.color.set('#ff0000'),
            direction: () => sun.target.position.setX(1),
            environment: () => scene.environmentIntensity++,
            fog: () => {
                scene.fog = new Fog('#ffffff');
            },
            position: () => post.position.setX(1),
            shadow: () => sun.shadow.bias++,
            // A light nothing changed must stop counting once it is hidden.
            hidden: () => {
                post.visible = false;
            },
            shown: () => {
                post.visible = true;
            },
            removed: () => post.removeFromParent(),
            // A lamp can come without any block that the cache holds.
            added: () => scene.add(new PointLight()),
        };
        for (const [name, change] of Object.entries(changes)) {
            const before = signature();
            assert.equal(signature(), before);
            change();
            assert.notEqual(signature(), before, name);
        }
    });

    it('keeps the capture when lights that are off change, or their order', () => {
        const { lamp, post, scene, signature } = createLitScene();
        const original = signature();
        scene.children.reverse();
        assert.equal(signature(), original);
        post.visible = false;
        const dark = signature();
        lamp.intensity = 5;
        assert.equal(signature(), dark);
        post.removeFromParent();
        assert.equal(signature(), dark);
    });
});

describe('layered static opaque scene cache', () => {
    it('rechecks shared materials on the next pass even when their version stays fixed', () => {
        const { registry, terrain, props } = createLayeredScene();
        const material = new MeshStandardMaterial();
        terrain.mesh.material = material;
        props.mesh.material = material;
        const cached = registry.getSnapshot();
        const changes = () =>
            countBoundaryLayerChanges(cached.boundaries, cached.liveBoundaries);
        const signature = () =>
            buildBoundaryRuntimeSignature(cached.renderables);
        const version = material.version;
        const original = signature();
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });
        material.color.setHex(0x552299);
        const recolored = signature();
        assert.notEqual(recolored, original);
        assert.equal(signature(), recolored);
        material.map = new Texture();
        const mapped = signature();
        assert.notEqual(mapped, recolored);
        material.map.needsUpdate = true;
        assert.notEqual(signature(), mapped);
        material.opacity = 0.75;
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 2 });
        material.opacity = 1;
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });
        assert.equal(material.version, version);
        // A shared material must never exempt a second mesh from its own checks.
        props.mesh.onBeforeRender = () => {};
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 1 });
    });

    it('holds wet and snowy ground and follows every input of its shader', (t) => {
        const { registry, terrain } = createLayeredScene();
        const { frost, localSnow, material } = createWeatherGround({
            source: new MeshStandardMaterial(),
        });
        // Reduced motion hides the sparkles, so the rime lies still.
        frost.intensity.value = 0.5;
        frost.sparkleAmount.value = 0;
        localSnow.uGrediceLocalSnowAreaCount.value = 1;
        const sheen = getRainWetSheenColorUniform().value;
        const midday = sheen.clone();
        t.after(() => sheen.copy(midday));
        terrain.mesh.material = material;
        const cached = registry.getSnapshot();
        assert.deepEqual(
            countBoundaryLayerChanges(cached.boundaries, cached.liveBoundaries),
            { becameCached: 0, becameLive: 0 },
        );

        const readUniforms = (): Record<string, IUniform> => {
            const { fragmentShader, vertexShader } = ShaderLib.standard;
            const shader = { fragmentShader, uniforms: {}, vertexShader };
            Reflect.apply(material.onBeforeCompile, material, [shader]);
            return shader.uniforms;
        };
        // The others belong to one program and keep their values.
        const compiled = readUniforms();
        const shared = Object.entries(readUniforms()).filter(
            ([name, uniform]) =>
                compiled[name] === uniform &&
                !name.startsWith('uGrediceFrostSparkle'),
        );
        assert.ok(shared.length > 0);
        const signature = () =>
            buildBoundaryRuntimeSignature(cached.renderables);
        for (const [name, uniform] of shared) {
            const before = signature();
            assert.equal(signature(), before);
            if (typeof uniform.value === 'number') uniform.value++;
            else if (uniform.value === sheen) sheen.offsetHSL(0, 0, 0.1);
            else uniform.value.fill(3);
            assert.notEqual(signature(), before, name);
        }
        const before = signature();
        frost.sparkleTime.value++;
        assert.equal(signature(), before);
    });

    it('keeps the capture when weather changes that its ground does not wear', () => {
        for (const { ground, other } of [
            {
                ground: createWeatherGround({ snow: false }),
                other: 'snowAmount',
            },
            { ground: createWeatherGround({ rain: false }), other: 'wetness' },
        ] as const) {
            const mesh = new Mesh(new BoxGeometry(), ground.material);
            const before = buildBoundaryRuntimeSignature([mesh]);
            ground[other].value++;
            assert.equal(buildBoundaryRuntimeSignature([mesh]), before);
        }
    });

    it('draws frosted ground live while its sparkles twinkle', () => {
        const ground = createWeatherGround();
        const soilFrost = createFrostSurfaceUniforms();
        const soil = applyGroundPatchMaterial(
            new MeshStandardMaterial(),
            'raisedBedSoil',
            { frost: soilFrost },
        );
        for (const { frost, material } of [
            ground,
            { frost: soilFrost, material: soil },
        ]) {
            const { registry, terrain } = createLayeredScene();
            terrain.mesh.material = material;
            const cached = registry.getSnapshot();
            const changes = () =>
                countBoundaryLayerChanges(
                    cached.boundaries,
                    cached.liveBoundaries,
                );
            const signature = () =>
                buildBoundaryRuntimeSignature(cached.renderables);
            const bare = signature();
            assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });

            frost.intensity.value = 0.5;
            assert.deepEqual(changes(), { becameCached: 0, becameLive: 1 });

            // Reduced motion hides the sparkles, and the rime lies still.
            frost.sparkleAmount.value = 0;
            assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });
            const frosted = signature();
            assert.notEqual(frosted, bare);
            frost.intensity.value = 1;
            assert.notEqual(signature(), frosted);
        }
    });

    it('draws ground live when it does not know the shader under or over the weather', () => {
        const unknown = new MeshStandardMaterial();
        unknown.onBeforeCompile = () => {};
        const under = createWeatherGround({ source: unknown }).material;
        const over = createWeatherGround().material;
        const { onBeforeCompile } = over;
        over.onBeforeCompile = (...hooked) =>
            onBeforeCompile.call(over, ...hooked);
        for (const material of [under, over]) {
            const { registry, terrain } = createLayeredScene();
            terrain.mesh.material = material;
            const { boundaries, liveBoundaries } = registry.getSnapshot();
            assert.deepEqual(
                countBoundaryLayerChanges(boundaries, liveBoundaries),
                { becameCached: 0, becameLive: 1 },
            );
        }
    });

    it('keeps per-mesh bindings, geometry edits and individual transforms in the signature', () => {
        const { registry, scene, terrain, props } = createLayeredScene();
        const geometry = terrain.mesh.geometry;
        props.mesh.geometry = geometry;
        const shared = terrain.mesh.material;
        const other = shared.clone();
        const extra = new Mesh(geometry, [shared, other]);
        props.entry.root.add(extra);
        props.mesh.material = shared;
        registry.markContentDirty();
        const snapshot = registry.getSnapshot();
        const signature = () => {
            scene.updateMatrixWorld();
            return buildBoundaryRuntimeSignature(snapshot.renderables);
        };
        const original = signature();
        extra.material.reverse();
        assert.notEqual(signature(), original);
        extra.material.reverse();
        assert.equal(signature(), original);
        props.mesh.material = other;
        assert.notEqual(signature(), original);
        props.mesh.material = shared;
        props.entry.root.position.x = 2;
        assert.notEqual(signature(), original);
        props.entry.root.position.x = 0;
        assert.equal(signature(), original);
        geometry.getAttribute('position').needsUpdate = true;
        const edited = signature();
        assert.notEqual(edited, original);
        geometry.setDrawRange(3, 6);
        assert.notEqual(signature(), edited);
        other.depthWrite = false;
        assert.deepEqual(
            countBoundaryLayerChanges(
                snapshot.boundaries,
                snapshot.liveBoundaries,
            ),
            { becameCached: 0, becameLive: 1 },
        );
    });

    it('invalidates an instant LOD swap after simplification and keeps both draws live during a fade', async (t) => {
        let reducedMotion = true;
        const savedWindow = Object.getOwnPropertyDescriptor(
            globalThis,
            'window',
        );
        Object.defineProperty(globalThis, 'window', {
            configurable: true,
            value: { matchMedia: () => ({ matches: reducedMotion }) },
        });
        t.after(() => {
            if (savedWindow)
                Object.defineProperty(globalThis, 'window', savedWindow);
            else Reflect.deleteProperty(globalThis, 'window');
        });

        const source = new SphereGeometry(0.5, 48, 24);
        const { entry, mesh } = createBoundary(
            'static-props',
            new Scene(),
            source,
        );
        registerModelLodSource(mesh);
        const registry = new StaticOpaqueSceneCacheRegistry(() => {});
        registry.setBoundary(Symbol(), entry);
        const tracker = trackModelLodGroup(entry.root, () => {});
        t.after(() => {
            tracker.dispose();
            source.dispose();
            mesh.material.dispose();
        });
        const camera = new PerspectiveCamera(60, 1, 0.1, 200);
        camera.position.z = 20;
        const viewport = { width: 400, height: 400 };
        const frame = new CameraFrame().update(camera, viewport);
        const cached = registry.getSnapshot();
        const signature = () =>
            buildBoundaryRuntimeSignature(cached.renderables);
        const changes = () => {
            const { boundaries, liveBoundaries } = registry.getSnapshot();
            return countBoundaryLayerChanges(boundaries, liveBoundaries);
        };

        // The camera is already stationary when an idle slot supplies the cheaper topology.
        assert.equal(tracker.update(frame, 0, 1), false);
        const originalSignature = signature();
        const [, , far] = await getModelLodGeometries(source);
        assert.equal(tracker.update(frame, 0.01, 1), false);
        assert.equal(mesh.geometry, far);
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });
        assert.notEqual(signature(), originalSignature);

        reducedMotion = false;
        camera.position.z = 2;
        frame.update(camera, viewport);
        assert.equal(tracker.update(frame, 0, 1), true);
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 1 });
        registry.invalidate('layer-change');
        assert.equal(tracker.update(frame, 0.09, 1), true);
        assert.deepEqual(registry.getSnapshot().liveBoundaries, [entry]);
        assert.deepEqual(changes(), { becameCached: 0, becameLive: 0 });
        assert.equal(tracker.update(frame, 0.12, 1), false);
        assert.equal(mesh.geometry, source);
        assert.deepEqual(changes(), { becameCached: 1, becameLive: 0 });
        registry.invalidate('layer-change');
        assert.deepEqual(registry.getSnapshot().boundaries, [entry]);
    });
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
        // The cache cannot replay a custom shader that it does not know.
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
