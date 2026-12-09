export async function installCullingPrototype({ cullCode, depthCode }) {
    function assert(condition, message) {
        if (!condition) throw new Error(message);
    }

    const {
        allStaticMeshes,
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
    } = await globalThis.captureStaticPacketFixture();

    const adapter = await navigator.gpu?.requestAdapter({
        powerPreference: 'high-performance',
    });
    assert(
        adapter && !adapter.info.isFallbackAdapter,
        'Native WebGPU adapter required',
    );
    const device = await adapter.requestDevice();
    const deviceErrors = [];
    device.addEventListener('uncapturederror', (event) =>
        deviceErrors.push(event.error.message),
    );
    const culler = await globalThis.createStaticPacketCuller({
        device,
        code: cullCode,
        packets: new Uint32Array(packetTable),
        spheres: new Float32Array(sphereTable),
        ranges: new Uint32Array(rangeTable),
        slots: drawSlots.length,
    });
    const commands = culler.commands;
    const outputBytes = culler.commandBytes;
    const planeStaging = new Float32Array(48);
    function encodeCulling(encoder, pose, viewCount = 2) {
        let offset = 0;
        for (let viewIndex = 0; viewIndex < viewCount; viewIndex++) {
            const shape = viewIndex === 0 ? pose.main : pose.shadow;
            for (const { normal, constant } of shape.planes) {
                planeStaging[offset++] = normal.x;
                planeStaging[offset++] = normal.y;
                planeStaging[offset++] = normal.z;
                planeStaging[offset++] = constant;
            }
        }
        culler.encode(encoder, planeStaging, viewCount);
    }

    function runCompute(pose, viewCount = 2) {
        const encoder = device.createCommandEncoder();
        encodeCulling(encoder, pose, viewCount);
        device.queue.submit([encoder.finish()]);
    }

    const commandRead = device.createBuffer({
        size: outputBytes,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    async function readCompute(pose, viewCount = 2) {
        const encoder = device.createCommandEncoder();
        encodeCulling(encoder, pose, viewCount);
        encoder.copyBufferToBuffer(commands, 0, commandRead, 0, outputBytes);
        device.queue.submit([encoder.finish()]);
        await commandRead.mapAsync(GPUMapMode.READ);
        try {
            return new Uint32Array(commandRead.getMappedRange().slice(0));
        } finally {
            commandRead.unmap();
        }
    }

    const uploadedVertices = new Float32Array(vertices);
    const { views, drawDepth, readDepth, depthThumbnail } =
        await globalThis.createDepthWitness({
            device,
            code: depthCode,
            sizes,
            drawSlots,
            commands,
            outputBytes,
            vertices: uploadedVertices,
            encodeCulling,
        });
    const vertexA = camera.position.clone();
    const vertexB = camera.position.clone();
    const vertexC = camera.position.clone();
    const intersection = camera.position.clone();

    function picksFromUploadedGeometry(source) {
        return rayPoints.map(([x, y]) => {
            raycaster.setFromCamera({ x, y }, source);
            const { ray } = raycaster;
            let min = Number.POSITIVE_INFINITY;
            const hits = new Map();
            const tieTolerance = 0.00005;
            for (const info of drawSlots) {
                if (!info.original) continue;
                const end = info.sourceFirst + info.sourceCount;
                for (let index = info.sourceFirst; index < end; index += 3) {
                    const offset = index * 3;
                    vertexA.fromArray(uploadedVertices, offset);
                    vertexB.fromArray(uploadedVertices, offset + 3);
                    vertexC.fromArray(uploadedVertices, offset + 6);
                    const side = info.object.material.side;
                    const hit =
                        side === 1
                            ? ray.intersectTriangle(
                                  vertexC,
                                  vertexB,
                                  vertexA,
                                  true,
                                  intersection,
                              )
                            : ray.intersectTriangle(
                                  vertexA,
                                  vertexB,
                                  vertexC,
                                  side === 0,
                                  intersection,
                              );
                    if (!hit) continue;
                    const distance = ray.origin.distanceTo(hit);
                    if (distance > min + tieTolerance) continue;
                    min = Math.min(min, distance);
                    const instance = info.native
                        ? Math.floor(
                              (index - info.sourceFirst) / info.geometryCount,
                          )
                        : null;
                    const key = JSON.stringify([info.slot, instance]);
                    const prior = hits.get(key);
                    if (!prior || distance < prior[1])
                        hits.set(key, [
                            info.object.name,
                            distance,
                            instance,
                            info.slot,
                        ]);
                }
            }
            return [...hits.values()]
                .filter((hit) => hit[1] <= min + tieTolerance)
                .sort((a, b) => a[1] - b[1])
                .map((hit) => [
                    hit[0],
                    Number(hit[1].toFixed(5)),
                    hit[2],
                    hit[3],
                ]);
        });
    }

    const replayMain = poses[0].main.clone();
    const replayShadow = poses[0].shadow.clone();
    function cpuCulling(pose, withPlan, viewCount = 2) {
        replayMain.copy(pose.main);
        if (viewCount === 2) replayShadow.copy(pose.shadow);
        let draws = 0;
        for (let viewIndex = 0; viewIndex < viewCount; viewIndex++) {
            const frustum = viewIndex === 0 ? replayMain : replayShadow;
            const view = viewIndex === 0 ? pose.camera : pose.shadowCamera;
            for (const info of drawSlots) {
                const { object } = info;
                if (viewIndex === 1 && !object.castShadow) continue;
                if (object.frustumCulled && !object.intersectsFrustum(frustum))
                    continue;
                draws++;
                if (withPlan) {
                    object.onBeforeRender(gl, scene, view);
                    // Read the draw plan so the range callback's result is consumed.
                    draws += info.stock
                        ? info.sourceCount
                        : info.native
                          ? object.count
                          : object.geometry.drawRange.count;
                    object.onAfterRender();
                }
            }
        }
        return draws;
    }

    async function parity() {
        const results = [];
        for (const [index, pose] of poses.entries()) {
            const reference = new Uint32Array(outputBytes / 4);
            for (const [slot, draw] of pose.live) reference.set(draw, slot * 4);
            const before = pose.pickSnapshot;
            const actual = await readCompute(pose);
            const after = picks(pose.camera);
            const mismatches = [];
            for (let slot = 0; slot < actual.length; slot += 4) {
                if (
                    actual[slot] !== reference[slot] ||
                    (reference[slot] &&
                        actual[slot + 2] !== reference[slot + 2])
                ) {
                    const item = drawSlots[(slot / 4) % drawSlots.length];
                    mismatches.push({
                        pass: slot / 4 < drawSlots.length ? 'main' : 'shadow',
                        name: item.object.name,
                        actual: [...actual.slice(slot, slot + 4)],
                        expected: [...reference.slice(slot, slot + 4)],
                    });
                }
            }
            const depths = [];
            const isWitnessPose = [0, 15, 31, 44, 60, 61].includes(index);
            const uploadedPicks = isWitnessPose
                ? picksFromUploadedGeometry(pose.camera)
                : null;
            if (isWitnessPose) {
                for (const [viewIndex, view] of views.entries()) {
                    const controlDepth = await readDepth(
                        pose,
                        viewIndex,
                        reference,
                    );
                    const candidateDepth = await readDepth(
                        pose,
                        viewIndex,
                        null,
                    );
                    let pixels = 0;
                    let differences = 0;
                    let covered = 0;
                    const pixelsPerRow = view.bytesPerRow / 4;
                    for (let y = 0; y < view.height; y++) {
                        for (let x = 0; x < view.width; x++) {
                            const at = y * pixelsPerRow + x;
                            pixels++;
                            if (controlDepth[at] < 1) covered++;
                            if (controlDepth[at] !== candidateDepth[at])
                                differences++;
                        }
                    }
                    depths.push({
                        pass: viewIndex === 0 ? 'main' : 'shadow',
                        size: [view.width, view.height],
                        pixels,
                        differences,
                        covered,
                        ...(index === 0
                            ? {
                                  thumbnail: depthThumbnail(
                                      candidateDepth,
                                      view,
                                  ),
                              }
                            : {}),
                    });
                }
            }
            results.push({
                index,
                mismatches,
                depths,
                changedShadowPose: index >= measurementPoseCount,
                mainDraws: [...pose.live.keys()].filter(
                    (slot) => slot < drawSlots.length,
                ).length,
                shadowDraws: [...pose.live.keys()].filter(
                    (slot) => slot >= drawSlots.length,
                ).length,
                picks: before,
                uploadedPicks,
                uploadedPickMatches:
                    uploadedPicks?.every((nearest, point) => {
                        const expected = before[point];
                        if (!expected) return nearest.length === 0;
                        return nearest.some(
                            (hit) =>
                                hit[0] === expected[0] &&
                                hit[2] === expected[2] &&
                                hit[3] === expected[3] &&
                                Math.abs(hit[1] - expected[1]) < 0.001,
                        );
                    }) ?? null,
                pickMatches: before.every(
                    (entry, i) =>
                        JSON.stringify(entry) === JSON.stringify(after[i]),
                ),
            });
        }
        assert(deviceErrors.length === 0, deviceErrors.join(' / '));
        return results;
    }

    async function verifyShadowReuse() {
        const pose = poses[15];
        const expected = await readCompute(pose);
        const previous = await readCompute(poses[44]);
        // A two-view dispatch with this synthetic shadow plane would clear
        // every shadow draw. A camera-only dispatch must keep the previous bank.
        const emptyShadow = pose.shadow.clone();
        emptyShadow.planes[0].normal.set(1, 0, 0);
        emptyShadow.planes[0].constant = -1000;
        const reused = await readCompute({ ...pose, shadow: emptyShadow }, 1);
        const boundary = drawSlots.length * 4;
        const cameraMatches = reused
            .subarray(0, boundary)
            .every((value, index) => value === expected[index]);
        const shadowMatches = reused
            .subarray(boundary)
            .every((value, index) => value === previous[boundary + index]);
        const shadowDraws = previous
            .subarray(boundary)
            .filter((value, index) => index % 4 === 0 && value > 0).length;
        assert(
            shadowDraws > 0 && cameraMatches && shadowMatches,
            'Camera-only dispatch changed the cached shadow bank',
        );
        return { cameraMatches, shadowMatches, shadowDraws };
    }

    async function benchmark(mode, frames = 480) {
        const batchSize = 8;
        const batches = [];
        let witness = 0;
        for (let frame = 0; frame < frames; frame += batchSize) {
            const start = performance.now();
            for (let step = 0; step < batchSize; step++) {
                const pose = poses[(frame + step) % measurementPoseCount];
                if (mode === 'webgl-cull') witness += cpuCulling(pose, false);
                else if (mode === 'webgl-plan')
                    witness += cpuCulling(pose, true);
                else if (mode === 'webgpu-compute') runCompute(pose);
                else if (mode === 'webgl-cull-main')
                    witness += cpuCulling(pose, false, 1);
                else if (mode === 'webgpu-compute-main') runCompute(pose, 1);
                else if (mode === 'webgpu-compute-draw') {
                    const encoder = device.createCommandEncoder();
                    encodeCulling(encoder, pose);
                    for (const [viewIndex, view] of views.entries()) {
                        device.queue.writeBuffer(
                            view.matrix,
                            0,
                            pose.matrices[viewIndex],
                        );
                        drawDepth(encoder, view, view.gpuBundle);
                    }
                    device.queue.submit([encoder.finish()]);
                } else throw new Error(`Unrecognized mode ${mode}`);
            }
            batches.push((performance.now() - start) / batchSize);
            if (mode.startsWith('webgpu'))
                await device.queue.onSubmittedWorkDone();
            // The interval between batches and GPU completion is excluded.
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
        assert(deviceErrors.length === 0, deviceErrors.join(' / '));
        return { mode, frames, batches, witness };
    }

    globalThis.__webgpuCulling = {
        parity,
        benchmark,
        verifyShadowReuse,
        destroy() {
            culler.destroy();
            device.destroy();
        },
    };
    return {
        revision,
        gpu: {
            vendor: adapter.info.vendor,
            architecture: adapter.info.architecture,
            device: adapter.info.device,
            fallback: adapter.info.isFallbackAdapter,
        },
        renderer,
        population: {
            stacks: population.profileGardenStackCount,
            blocks: population.profileGardenBlockCount,
            raisedBeds: population.profileGardenRaisedBedCount,
        },
        poses: measurementPoseCount,
        parityPoses: poses.length,
        quality: population.qualityTier,
        reportedDpr: devicePixelRatio,
        sizes,
        packets: packetTable.length / 8,
        multiSourcePackets: groups.size,
        multiSourceCasters: drawSlots.filter(
            (info) => !info.stock && info.object.castShadow,
        ).length,
        meshQueries: drawSlots.length,
        shadowQueries: drawSlots.filter((info) => info.object.castShadow)
            .length,
        allStaticMeshes,
        spheres: sphereTable.length / 4,
        vertexCount: vertices.length / 3,
        timedShadowMatrices: new Set(
            poses
                .slice(0, measurementPoseCount)
                .map((pose) => String(pose.matrices[1])),
        ).size,
        parityShadowMatrices: new Set(
            poses.map((pose) => String(pose.matrices[1])),
        ).size,
        userAgent: navigator.userAgent,
    };
}
