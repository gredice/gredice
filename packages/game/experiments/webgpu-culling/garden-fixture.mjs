export function installSceneProbe() {
    const scenes = [];
    globalThis.__THREE_DEVTOOLS__ = new EventTarget();
    globalThis.__THREE_DEVTOOLS__.addEventListener('observe', (event) => {
        if (event.detail?.isScene) scenes.push(new WeakRef(event.detail));
    });
    globalThis.gardenRoot = () =>
        scenes
            .map((ref) => ref.deref()?.__r3f?.root?.getState())
            .find((state) =>
                state?.scene?.getObjectByName('Particles:default'),
            );
    globalThis.gardenPreviewScene = () =>
        scenes
            .map((ref) => ref.deref())
            .findLast(
                (scene) =>
                    scene?.name === 'GardenRendererPreview' &&
                    scene.children.length > 0,
            );
}

/** Capture the production reference and freeze it for the culling replay. */
export async function captureStaticPacketFixture() {
    function assert(condition, message) {
        if (!condition) throw new Error(message);
    }

    const state = globalThis.gardenRoot();
    const { gl, scene, camera } = state;
    const glContext = gl.getContext();
    const webGlInfo = glContext.getExtension('WEBGL_debug_renderer_info');
    const renderer = glContext.getParameter(webGlInfo.UNMASKED_RENDERER_WEBGL);
    const population = globalThis.__grediceGameProfile;
    assert(
        glContext instanceof WebGL2RenderingContext,
        'Expected production WebGL 2',
    );
    assert(
        population?.profileGardenStackCount === 625 &&
            population?.profileGardenBlockCount === 661,
        'Unexpected dense garden population',
    );
    state.setFrameloop('never');
    scene.updateMatrixWorld(true);

    const groups = new Map();
    const allPackets = [];
    scene.traverseVisible((object) => {
        if (!object.name?.startsWith('StaticRenderPacket:') || !object.isMesh)
            return;
        allPackets.push(object);
        if (!object.visibility?.groups?.length) return;
        if (!groups.has(object.visibility)) groups.set(object.visibility, []);
        groups.get(object.visibility).push(object);
    });
    assert(groups.size >= 15, 'Retained multi-source packets did not mount');
    const byObject = new Map();
    const packetTable = [];
    const sphereTable = [];
    const rangeTable = [];
    const vertices = [];
    const drawSlots = [];
    const scratchMatrix = camera.matrixWorld.clone();
    const instanceMatrix = scratchMatrix.clone();
    const point = camera.position.clone();
    function appendTriangles(object, instances, native, start, count) {
        assert(
            !Array.isArray(object.material),
            'Expected one material per packet',
        );
        const position = object.geometry.getAttribute('position');
        const indices = object.geometry.getIndex();
        for (let instance = 0; instance < instances; instance++) {
            scratchMatrix.copy(object.matrixWorld);
            if (native) {
                object.getMatrixAt(instance, instanceMatrix);
                scratchMatrix.multiply(instanceMatrix);
            }
            for (let index = start; index < start + count; index++) {
                point
                    .fromBufferAttribute(
                        position,
                        indices ? indices.getX(index) : index,
                    )
                    .applyMatrix4(scratchMatrix);
                vertices.push(point.x, point.y, point.z);
            }
        }
    }

    function pushSphere(local, matrix) {
        const bound = local.clone().applyMatrix4(matrix);
        sphereTable.push(
            bound.center.x,
            bound.center.y,
            bound.center.z,
            bound.radius,
        );
    }
    for (const [visibility, meshes] of groups) {
        const aggregate = meshes.find((mesh) => mesh.group === undefined);
        assert(aggregate?.frustumCulled, 'Missing culled aggregate');
        assert(
            visibility.groups.length <= 32,
            'Prototype group mask supports up to 32 spheres',
        );
        assert(
            meshes.length === visibility.ranges.length + 1,
            'Packet membership changed',
        );
        const ordered = [
            aggregate,
            ...meshes
                .filter((mesh) => mesh !== aggregate)
                .sort(
                    (a, b) =>
                        (a.rangeIndex ?? a.group) - (b.rangeIndex ?? b.group),
                ),
        ];
        assert(
            ordered.every((mesh) =>
                mesh.matrixWorld.equals(aggregate.matrixWorld),
            ),
            'Packet meshes have different transforms',
        );
        assert(
            ordered.every((mesh) => mesh.castShadow === aggregate.castShadow),
            'Mixed packet shadow policy',
        );
        const geometry = aggregate.geometry;
        const position = geometry.getAttribute('position');
        const indices = geometry.getIndex();
        const geometryCount = indices?.count ?? position.count;
        const native = typeof aggregate.authoredCount === 'number';
        const firstVertex = vertices.length / 3;
        const meshIndices = native ? aggregate.authoredCount : 1;
        appendTriangles(aggregate, meshIndices, native, 0, geometryCount);
        const sphereFirst = sphereTable.length / 4;
        for (const local of visibility.groups) {
            pushSphere(local, aggregate.matrixWorld);
        }
        const rangeFirst = rangeTable.length / 4;
        const multiplier = native ? geometryCount : 1;
        for (const range of visibility.ranges) {
            rangeTable.push(
                firstVertex + range.start * multiplier,
                range.count * multiplier,
                range.group,
                0,
            );
        }
        const slot = drawSlots.length;
        packetTable.push(
            sphereFirst,
            visibility.groups.length,
            rangeFirst,
            visibility.ranges.length,
            slot,
            firstVertex,
            geometryCount * meshIndices,
            Number(aggregate.castShadow),
        );
        for (const [index, object] of ordered.entries()) {
            const range = index
                ? visibility.ranges[index - 1]
                : {
                      start: 0,
                      count: (geometryCount * meshIndices) / multiplier,
                  };
            const info = {
                object,
                native,
                geometryCount,
                slot: slot + index,
                packetFirstVertex: firstVertex,
                multiplier,
                sourceFirst: firstVertex + range.start * multiplier,
                sourceCount: range.count * multiplier,
                original: index > 0,
            };
            byObject.set(object, info);
            drawSlots.push(info);
        }
    }

    for (const object of allPackets) {
        if (byObject.has(object)) continue;
        const geometry = object.geometry;
        const position = geometry.getAttribute('position');
        const indices = geometry.getIndex();
        const geometryCount = indices?.count ?? position.count;
        const native = object.isInstancedMesh === true;
        const instanceCount = native ? object.count : 1;
        const firstVertex = vertices.length / 3;
        const sourceStart = geometry.drawRange.start;
        const sourceSize = Math.min(
            geometryCount - sourceStart,
            geometry.drawRange.count,
        );
        assert(sourceSize > 0 && sourceStart >= 0, 'Invalid stock draw range');
        appendTriangles(object, instanceCount, native, sourceStart, sourceSize);
        const sphereFirst = sphereTable.length / 4;
        if (object.frustumCulled) {
            if ('boundingSphere' in object) {
                if (!object.boundingSphere) object.computeBoundingSphere();
            } else if (!geometry.boundingSphere) {
                geometry.computeBoundingSphere();
            }
            const bound = object.boundingSphere ?? geometry.boundingSphere;
            assert(bound, 'Missing stock culling sphere');
            pushSphere(bound, object.matrixWorld);
        }
        const slot = drawSlots.length;
        packetTable.push(
            sphereFirst,
            Number(object.frustumCulled),
            0,
            0,
            slot,
            firstVertex,
            sourceSize * instanceCount,
            Number(object.castShadow),
        );
        const info = {
            object,
            native,
            geometryCount: sourceSize,
            slot,
            packetFirstVertex: firstVertex,
            multiplier: native ? sourceSize : 1,
            sourceFirst: firstVertex,
            sourceCount: sourceSize * instanceCount,
            stock: true,
            original: true,
        };
        byObject.set(object, info);
        drawSlots.push(info);
    }

    let mainFrustum;
    let shadowFrustum;
    let shadowCamera;
    let liveDraws;
    const shadowCameras = new Set();
    function observeProductionDraw() {
        const originalDirect = gl.renderBufferDirect;
        const savedIntersections = new Map();
        liveDraws = new Map();
        mainFrustum = null;
        shadowFrustum = null;
        shadowCamera = null;
        let first = null;
        const frusta = new Map();
        for (const { object } of drawSlots) {
            const original = object.intersectsFrustum;
            savedIntersections.set(object, original);
            object.intersectsFrustum = function (frustum) {
                if (!frusta.has(frustum)) {
                    const snapshot = frustum.clone();
                    if (!first) first = snapshot;
                    frusta.set(frustum, snapshot);
                }
                return original.call(this, frustum);
            };
        }
        gl.renderBufferDirect = function (...args) {
            const [cameraArg, , geometry, , object, group] = args;
            const info = byObject.get(object);
            if (info) {
                const view = camera === cameraArg ? 0 : 1;
                if (view === 1) {
                    assert(
                        cameraArg.isCamera && cameraArg !== camera,
                        'Unexpected shadow camera',
                    );
                    shadowCameras.add(cameraArg);
                    shadowCamera ??= cameraArg.clone();
                }
                const range = geometry.drawRange;
                const src =
                    info.stock || object.group === undefined
                        ? 0
                        : object.visibility.ranges[
                              object.rangeIndex ?? object.group
                          ].start;
                const start = info.native ? src : range.start;
                const count = info.native ? object.count : range.count;
                assert(
                    (info.stock || Number.isFinite(count)) && !group,
                    'Expected one position stream per packet',
                );
                const key = view * drawSlots.length + info.slot;
                assert(
                    !liveDraws.has(key),
                    'Duplicate production pass for packet slot',
                );
                liveDraws.set(
                    key,
                    info.stock
                        ? [info.sourceCount, 1, info.sourceFirst, 0]
                        : [
                              count * info.multiplier,
                              1,
                              info.packetFirstVertex + start * info.multiplier,
                              0,
                          ],
                );
            }
            return originalDirect.apply(this, args);
        };
        const autoUpdate = gl.shadowMap.autoUpdate;
        gl.shadowMap.autoUpdate = true;
        gl.shadowMap.needsUpdate = true;
        scene.traverse((object) => {
            if (object.shadow) object.shadow.needsUpdate = true;
        });
        try {
            gl.render(scene, camera);
        } finally {
            gl.renderBufferDirect = originalDirect;
            gl.shadowMap.autoUpdate = autoUpdate;
            for (const [object, method] of savedIntersections)
                object.intersectsFrustum = method;
        }
        [mainFrustum, shadowFrustum] = frusta.values();
        assert(
            first === mainFrustum &&
                shadowFrustum &&
                shadowCamera &&
                shadowCameras.size === 1 &&
                frusta.size === 2,
            'Expected one observed main and one shadow frustum: ' +
                JSON.stringify({
                    frusta: frusta.size,
                    shadowCameras: shadowCameras.size,
                    shadowDraws: [...liveDraws.keys()].filter(
                        (slot) => slot >= drawSlots.length,
                    ).length,
                    customCasters: drawSlots.filter(
                        (info) => !info.stock && info.object.castShadow,
                    ).length,
                    sunEnabled: gl.shadowMap.enabled,
                }),
        );
        assert(liveDraws.size > 0, 'Production control drew no static packets');
        return { mainFrustum, shadowFrustum, shadowCamera, liveDraws };
    }

    const origin = globalThis.__grediceGameProfile.gameCameraSnapshot;
    function setPose(index) {
        const offset = origin.position.map(
            (value, i) => value - origin.target[i],
        );
        const phase = (index / 60) * Math.PI * 2;
        const angle = 0.6 * Math.sin(2 * phase);
        const x = origin.target[0] + 4 * Math.sin(phase);
        const z = origin.target[2] + 3 * Math.sin(2 * phase);
        camera.position.set(
            x + offset[0] * Math.cos(angle) - offset[2] * Math.sin(angle),
            origin.position[1],
            z + offset[0] * Math.sin(angle) + offset[2] * Math.cos(angle),
        );
        camera.lookAt(x, origin.target[1], z);
        camera.zoom = origin.zoom * (1.1 + 0.45 * Math.sin(phase * 2));
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
    }

    function combined(source) {
        return source.projectionMatrix
            .clone()
            .multiply(source.matrixWorldInverse);
    }

    const raycaster = new state.raycaster.constructor();
    const rayPoints = [
        [0, 0],
        [-0.4, 0.2],
        [0.35, -0.2],
        [0.6, 0.35],
        [0.15, 0.55],
        [0.87, -0.88],
        [-0.93, 0.89],
    ];
    function picks(source) {
        return rayPoints.map(([x, y]) => {
            raycaster.setFromCamera({ x, y }, source);
            const hit = raycaster.intersectObjects(allPackets, false)[0];
            return hit
                ? [
                      hit.object.name,
                      Number(hit.distance.toFixed(5)),
                      hit.instanceId ?? null,
                      byObject.get(hit.object)?.slot,
                  ]
                : null;
        });
    }

    // Collect the rendered control's actual main/shadow frusta at each pose.
    // These are also the exact plane inputs for the GPU candidate.
    const poses = [];
    function recordPose(index) {
        setPose(index);
        const observed = observeProductionDraw();
        poses.push({
            main: observed.mainFrustum,
            shadow: observed.shadowFrustum,
            camera: camera.clone(),
            shadowCamera: observed.shadowCamera,
            matrices: [
                new Float32Array(combined(camera).elements),
                new Float32Array(combined(observed.shadowCamera).elements),
            ],
            live: observed.liveDraws,
            pickSnapshot: picks(camera),
        });
    }
    const measurementPoseCount = 60;
    for (let i = 0; i < measurementPoseCount; i++) recordPose(i);
    const lights = [];
    scene.traverse((object) => {
        if (object.isDirectionalLight && object.castShadow) lights.push(object);
    });
    assert(lights.length === 1, 'Expected one directional shadow caster');
    const light = lights[0];
    const originalLight = light.position.clone();
    try {
        light.position.x += 8;
        light.position.z -= 11;
        recordPose(27);
        light.position.x -= 19;
        light.position.z += 17;
        recordPose(42);
    } finally {
        light.position.copy(originalLight);
    }
    // Complete the paired packet snapshot in one task, before React/worker
    // callbacks can swap retained geometry between camera poses.
    camera.position.set(...origin.position);
    camera.lookAt(...origin.target);
    camera.zoom = origin.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    assert(
        poses.every(
            (pose) =>
                pose.camera.reversedDepth !== true &&
                pose.shadowCamera.reversedDepth !== true,
        ),
        'Depth witness expects WebGL forward clip space',
    );

    let shadowSize = 0;
    scene.traverse((object) => {
        if (object.isDirectionalLight && object.castShadow)
            shadowSize = Math.max(shadowSize, object.shadow.mapSize.x);
    });
    assert(shadowSize === 2048, 'Unexpected production shadow size');
    const sizes = [
        [glContext.drawingBufferWidth, glContext.drawingBufferHeight],
        [shadowSize, shadowSize],
    ];
    const build = document.querySelector('[data-game-profile-source-commit]');
    const revision = build?.getAttribute('data-game-profile-source-commit');
    assert(
        /^[0-9a-f]{40}$/.test(revision ?? '') &&
            build?.getAttribute('data-game-profile-source-dirty') === 'false',
        'Serve Garden from a clean production build with profiling provenance',
    );
    return {
        allStaticMeshes: allPackets.length,
        camera,
        drawSlots,
        gl,
        groups,
        measurementPoseCount,
        packetTable,
        picks,
        population,
        poses,
        rangeTable,
        rayPoints,
        raycaster,
        renderer,
        revision,
        scene,
        sizes,
        sphereTable,
        vertices,
    };
}
