import assert from 'node:assert/strict';
import test from 'node:test';
import {
    DoubleSide,
    FrontSide,
    Group,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    OrthographicCamera,
    PlaneGeometry,
    Scene,
} from 'three';
import {
    createGardenStartupShaderPrewarm,
    queueGardenTerrainShader,
    registerGardenTerrainShaderLinks,
} from './gardenStartupShaderPrewarm';

test('links a bounded set of first-frame programs without reparenting or masking', () => {
    const camera = new OrthographicCamera();
    const scene = new Scene();
    const group = new Group();
    const geometry = new PlaneGeometry();
    const first = new Mesh(geometry, new MeshStandardMaterial());
    const opaque = [
        first,
        ...Array.from(
            { length: 15 },
            () => new Mesh(geometry, new MeshStandardMaterial()),
        ),
    ];
    const duplicate = new Mesh(geometry, first.material);
    const waterfall = new Mesh(
        geometry,
        new MeshStandardMaterial({ side: DoubleSide, transparent: true }),
    );
    const foam = new Mesh(
        geometry,
        new MeshStandardMaterial({
            forceSinglePass: true,
            side: DoubleSide,
            transparent: true,
        }),
    );
    group.add(first, duplicate, ...opaque.slice(1), waterfall, foam);
    scene.add(group);
    const batches: Mesh[][] = [];
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () => assert.fail('initial programs only start linking'),
        linkPrograms: (batch, batchCamera, targetScene) => {
            assert.equal(batchCamera, camera);
            assert.equal(targetScene, scene);
            assert.equal(waterfall.parent, group);
            const meshes: Mesh[] = [];
            batch.traverse((object) => {
                assert.ok(object instanceof Mesh);
                assert.ok(object.layers.test(camera.layers));
                meshes.push(object);
            });
            batches.push(meshes);
        },
        requestRender: () => assert.fail('the first frame does not wait'),
        scene,
        shadowMap: { autoUpdate: false, enabled: true, needsUpdate: true },
    });

    try {
        assert.equal(warmup.prepareFrame(camera, 0), null);
        assert.deepEqual(
            batches.map((meshes) => meshes.map(({ id }) => id)),
            [[waterfall, ...opaque.slice(0, 14)].map(({ id }) => id)],
        );
        assert.equal(warmup.prepareFrame(camera, 20), null);
        assert.equal(batches.length, 1);
    } finally {
        warmup.stop();
        geometry.dispose();
        for (const mesh of [...opaque, waterfall, foam])
            mesh.material.dispose();
    }
});

test('restores a two-pass material when initial linking throws', () => {
    const camera = new OrthographicCamera();
    const scene = new Scene();
    const geometry = new PlaneGeometry();
    const material = new MeshStandardMaterial({
        side: DoubleSide,
        transparent: true,
    });
    const waterfall = new Mesh(geometry, material);
    scene.add(waterfall);
    let attempts = 0;
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () => assert.fail('follow-up warmup has stopped'),
        linkPrograms: () => {
            attempts++;
            material.side = FrontSide;
            throw new Error('shader link interrupted');
        },
        requestRender: () => assert.fail('the live frame should continue'),
        scene,
        shadowMap: { autoUpdate: false, enabled: true, needsUpdate: true },
    });

    try {
        assert.equal(warmup.prepareFrame(camera, 0), null);
        assert.equal(material.side, DoubleSide);
        assert.equal(waterfall.parent, scene);
        assert.equal(warmup.prepareFrame(camera, 20), null);
        assert.equal(attempts, 1);
    } finally {
        warmup.stop();
        geometry.dispose();
        material.dispose();
    }
});

test('warms a bounded group of new terrain variants without reparenting or hiding the picker', async () => {
    const scene = new Scene();
    const camera = new OrthographicCamera();
    const geometry = new PlaneGeometry();
    const first = new Mesh(geometry, new MeshStandardMaterial());
    const picker = new Mesh(geometry, new MeshBasicMaterial());
    const props = Array.from(
        { length: 5 },
        () => new Mesh(geometry, new MeshStandardMaterial()),
    );
    const grassMaterial = new MeshStandardMaterial();
    grassMaterial.name = 'Material.Grass';
    const mergedGrass = new Mesh(geometry, grassMaterial);
    const instancedGrass = new InstancedMesh(geometry, grassMaterial, 1);
    const nested = new Group();
    nested.add(mergedGrass);
    const submitted: number[][] = [];
    let renders = 0;
    const warmup = createGardenStartupShaderPrewarm({
        compile: async (batch, batchCamera, targetScene) => {
            assert.equal(batchCamera, camera);
            assert.equal(targetScene, scene);
            assert.equal(mergedGrass.parent, nested);
            const ids: number[] = [];
            batch.traverse(({ id }) => ids.push(id));
            submitted.push(ids);
        },
        linkPrograms: () => {},
        requestRender: () => {
            renders += 1;
        },
        scene,
        shadowMap: { autoUpdate: false, enabled: false, needsUpdate: false },
    });

    try {
        scene.add(first, picker);
        assert.equal(warmup.prepareFrame(camera, 0), null);
        scene.add(...props, nested, instancedGrass);
        const maskForDraw = warmup.prepareFrame(camera, 20);
        assert.ok(maskForDraw);
        assert.deepEqual(submitted[0], [
            mergedGrass.id,
            props[0]?.id,
            props[1]?.id,
            props[2]?.id,
        ]);

        const restore = maskForDraw();
        assert.equal(first.layers.mask, 1);
        assert.equal(picker.layers.mask, 1);
        assert.equal(mergedGrass.layers.mask, 0);
        restore();
        assert.equal(mergedGrass.layers.mask, 1);
        await Promise.resolve();
        assert.equal(renders, 1);

        const maskForNextDraw = warmup.prepareFrame(camera, 40);
        assert.ok(maskForNextDraw);
        assert.deepEqual(submitted[1], [
            instancedGrass.id,
            ...props.slice(3).map(({ id }) => id),
        ]);
        const restoreNext = maskForNextDraw();
        assert.equal(mergedGrass.layers.mask, 1);
        assert.equal(props[4]?.layers.mask, 0);
        restoreNext();
        await Promise.resolve();
        assert.equal(renders, 2);
        assert.equal(warmup.prepareFrame(camera, 60), null);
    } finally {
        warmup.stop();
        geometry.dispose();
        first.material.dispose();
        picker.material.dispose();
        grassMaterial.dispose();
        instancedGrass.dispose();
        for (const prop of props) prop.material.dispose();
    }
});

test('a rejected warmup restores the regular renderer', async () => {
    const camera = new OrthographicCamera();
    const scene = new Scene();
    const geometry = new PlaneGeometry();
    const material = new MeshStandardMaterial();
    let renders = 0;
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () => {
            throw new Error('shader compile failed');
        },
        linkPrograms: () => {},
        requestRender: () => {
            renders += 1;
        },
        scene,
        shadowMap: { autoUpdate: false, enabled: false, needsUpdate: false },
    });
    try {
        warmup.prepareFrame(camera, 0);
        scene.add(new Mesh(geometry, material));
        assert.ok(warmup.prepareFrame(camera, 20));
        await Promise.resolve();
        assert.equal(renders, 1);
        assert.equal(warmup.prepareFrame(camera, 30), null);
    } finally {
        warmup.stop();
        material.dispose();
        geometry.dispose();
    }
});

test('a staged caster preserves the one-shot shadow refresh for its first full render', async () => {
    const camera = new OrthographicCamera();
    const scene = new Scene();
    const geometry = new PlaneGeometry();
    const material = new MeshStandardMaterial();
    const caster = new Mesh(geometry, material);
    caster.castShadow = true;
    const shadowMap = { autoUpdate: false, enabled: true, needsUpdate: false };
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () => {},
        linkPrograms: () => {},
        requestRender: () => {},
        scene,
        shadowMap,
    });

    try {
        warmup.prepareFrame(camera, 0);
        scene.add(caster);
        // The layout's final geometry update requests one shadow pass.
        shadowMap.needsUpdate = true;
        const maskForDraw = warmup.prepareFrame(camera, 20);
        assert.ok(maskForDraw);
        const restore = maskForDraw();
        assert.equal(caster.layers.test(camera.layers), false);
        assert.equal(shadowMap.needsUpdate, false);
        restore();
        await Promise.resolve();

        assert.equal(warmup.prepareFrame(camera, 40), null);
        assert.equal(caster.layers.test(camera.layers), true);
        assert.equal(shadowMap.needsUpdate, true);
    } finally {
        warmup.stop();
        material.dispose();
        geometry.dispose();
    }
});

test('starts bounded late links on an existing covered frame without replacing a pending material program', () => {
    const scene = new Scene();
    const camera = new OrthographicCamera();
    const geometry = new PlaneGeometry();
    const existing = new Mesh(geometry, new MeshStandardMaterial());
    const compiling = new Mesh(geometry, new MeshStandardMaterial());
    const otherVariant = new InstancedMesh(geometry, compiling.material, 1);
    const late = Array.from(
        { length: 10 },
        () => new Mesh(geometry, new MeshStandardMaterial()),
    );
    const linked: number[][] = [];
    const warmup = createGardenStartupShaderPrewarm({
        compile: () => new Promise<never>(() => {}),
        linkPrograms: (batch) => {
            const ids: number[] = [];
            batch.traverse(({ id }) => ids.push(id));
            linked.push(ids);
        },
        requestRender: () => assert.fail('confirmation adds no render request'),
        scene,
        shadowMap: { autoUpdate: false, enabled: true, needsUpdate: true },
    });

    try {
        scene.add(existing);
        assert.equal(warmup.prepareFrame(camera, 0), null);
        scene.add(compiling);
        assert.ok(warmup.prepareFrame(camera, 20));
        scene.add(otherVariant, ...late);
        assert.ok(warmup.prepareFrame(camera, 40, true));
        assert.deepEqual(linked, [
            [existing.id],
            late.slice(0, 8).map(({ id }) => id),
        ]);
        assert.ok(warmup.prepareFrame(camera, 60, true));
        assert.equal(linked.length, 2);
        assert.equal(late[0]?.parent, scene);
    } finally {
        warmup.stop();
        geometry.dispose();
        for (const mesh of [existing, compiling, ...late])
            mesh.material.dispose();
    }
});

test('links the committed terrain mesh and material once before a full draw, including after the deadline', async () => {
    const camera = new OrthographicCamera();
    const scene = new Scene();
    const preview = new Scene();
    const geometry = new PlaneGeometry();
    const meshes = Array.from({ length: 10 }, () => {
        const material = new MeshStandardMaterial();
        material.name = 'Material.Grass:TerrainEdge:IntegratedWeatherSurface';
        return new Mesh(geometry, material);
    });
    const shadowMap = { autoUpdate: false, enabled: true, needsUpdate: true };
    const linked: Mesh[][] = [];
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () =>
            assert.fail('mounted terrain never polls for its links'),
        linkPrograms: (batch, batchCamera, target) => {
            assert.equal(batchCamera, camera);
            assert.equal(target, scene);
            const exact: Mesh[] = [];
            for (const mesh of batch.children) {
                assert.ok(mesh instanceof Mesh && mesh.parent === scene);
                assert.ok(mesh.layers.test(camera.layers));
                exact.push(mesh);
            }
            linked.push(exact);
        },
        requestRender: () =>
            assert.fail('the commit already requested a frame'),
        terrainCamera: () => camera,
        scene,
        shadowMap,
    });
    const unregister = registerGardenTerrainShaderLinks(
        scene,
        warmup.queueTerrainMesh,
    );
    try {
        assert.equal(warmup.prepareFrame(camera, 0), null);
        assert.equal(warmup.prepareFrame(camera, 1_200), null);
        scene.add(...meshes);
        const removed = meshes[0];
        queueGardenTerrainShader(scene, removed);
        removed.removeFromParent();
        for (const mesh of meshes.slice(1)) {
            queueGardenTerrainShader(preview, mesh);
            queueGardenTerrainShader(scene, mesh);
            queueGardenTerrainShader(scene, mesh);
        }
        await Promise.resolve();
        assert.deepEqual(linked, [meshes.slice(1, 9)]);
        assert.equal(warmup.prepareFrame(camera, 2_500), null);
        assert.equal(shadowMap.needsUpdate, true);
        for (const mesh of meshes) queueGardenTerrainShader(scene, mesh);
        await Promise.resolve();
        assert.equal(linked.length, 1);
    } finally {
        unregister();
        warmup.stop();
        geometry.dispose();
        for (const mesh of meshes) mesh.material.dispose();
    }
});

test('cancels a terrain link queued just before renderer disposal', async () => {
    const scene = new Scene();
    const camera = new OrthographicCamera();
    const mesh = new Mesh(new PlaneGeometry(), new MeshStandardMaterial());
    mesh.material.name = 'Material.Dirt';
    scene.add(mesh);
    const warmup = createGardenStartupShaderPrewarm({
        compile: async () => {},
        linkPrograms: () => assert.fail('the renderer has been torn down'),
        requestRender: () => {},
        scene,
        shadowMap: { enabled: false, autoUpdate: false, needsUpdate: false },
        terrainCamera: () => camera,
    });
    warmup.finishStaging();
    warmup.queueTerrainMesh(mesh);
    warmup.stop();
    await Promise.resolve();
    mesh.material.dispose();
    mesh.geometry.dispose();
});
