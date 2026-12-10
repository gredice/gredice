// These functions are passed to Playwright and run in the profile page.
export function installOpaqueGpuProbe({ timing, disableWebGpu = false }) {
    const probe = {
        adapter: null,
        device: null,
        presented: 0,
        frame: null,
        outputPending: false,
        timestamps: null,
    };
    globalThis.gardenOpaqueGpuProbe = probe;
    if (disableWebGpu) {
        Object.defineProperty(navigator, 'gpu', { value: undefined });
        return;
    }
    if (!globalThis.GPUAdapter) return;

    const requestAdapter = GPU.prototype.requestAdapter;
    GPU.prototype.requestAdapter = async function (...args) {
        const adapter = await requestAdapter.apply(this, args);
        if (adapter) {
            const { vendor, architecture, description, isFallbackAdapter } =
                adapter.info;
            probe.adapter = {
                vendor,
                architecture,
                description,
                isFallbackAdapter: isFallbackAdapter ?? null,
            };
        }
        return adapter;
    };
    const requestDevice = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (descriptor) {
        const requiredFeatures = new Set(descriptor?.requiredFeatures ?? []);
        if (timing && this.features.has('timestamp-query')) {
            requiredFeatures.add('timestamp-query');
        }
        probe.device = await requestDevice.call(this, {
            ...descriptor,
            requiredFeatures,
        });
        return probe.device;
    };

    const getCurrentTexture = GPUCanvasContext.prototype.getCurrentTexture;
    GPUCanvasContext.prototype.getCurrentTexture = function (...args) {
        const texture = getCurrentTexture.apply(this, args);
        probe.outputPending = true;
        if (probe.frame && probe.frame.gpuEncodeStart === null) {
            probe.frame.gpuEncodeStart = performance.now();
        }
        return texture;
    };
    const submit = GPUQueue.prototype.submit;
    GPUQueue.prototype.submit = function (...args) {
        const result = submit.apply(this, args);
        if (probe.outputPending) {
            probe.outputPending = false;
            probe.presented++;
            if (probe.frame) probe.frame.gpuSubmittedAt = performance.now();
        }
        if (probe.frame) probe.frame.gpuQueueSubmissions++;
        return result;
    };

    if (!timing) return;
    function timestamp(scope, original) {
        const { frame, timestamps } = probe;
        if (!(frame && timestamps)) return original;
        frame.gpuPasses++;
        if (original || timestamps.samples.length * 2 + 1 >= timestamps.size) {
            timestamps.untracked++;
            return original;
        }
        const index = timestamps.samples.length * 2;
        timestamps.samples.push({ frame: frame.index, scope, index });
        return {
            querySet: timestamps.querySet,
            beginningOfPassWriteIndex: index,
            endOfPassWriteIndex: index + 1,
        };
    }
    const compute = GPUCommandEncoder.prototype.beginComputePass;
    GPUCommandEncoder.prototype.beginComputePass = function (descriptor) {
        const timestampWrites = timestamp(
            'compute',
            descriptor?.timestampWrites,
        );
        return compute.call(
            this,
            timestampWrites ? { ...descriptor, timestampWrites } : descriptor,
        );
    };
    // Three labels its shadow depth textures but also allocates a color
    // attachment for a shadow map. Count actual shadow views by texture name.
    const shadowViews = new WeakSet();
    const createView = GPUTexture.prototype.createView;
    GPUTexture.prototype.createView = function (...args) {
        const view = createView.apply(this, args);
        if (this.label === 'ShadowDepthTexture' || this.label === 'ShadowMap') {
            shadowViews.add(view);
        }
        return view;
    };
    const render = GPUCommandEncoder.prototype.beginRenderPass;
    GPUCommandEncoder.prototype.beginRenderPass = function (descriptor) {
        const shadow =
            shadowViews.has(descriptor.depthStencilAttachment?.view) ||
            descriptor.colorAttachments.some(
                (attachment) =>
                    attachment &&
                    (shadowViews.has(attachment.view) ||
                        shadowViews.has(attachment.resolveTarget)),
            );
        const scope = shadow
            ? 'shadow'
            : descriptor.colorAttachments.some(Boolean)
              ? 'color'
              : 'depth';
        const timestampWrites = timestamp(scope, descriptor.timestampWrites);
        return render.call(
            this,
            timestampWrites ? { ...descriptor, timestampWrites } : descriptor,
        );
    };
}

export function prepareOpaqueBenchmark({ timing, activity = false }) {
    const root = globalThis.gardenRoot();
    const { gl, camera, scene } = root;
    const profile = () => globalThis.__grediceGameProfile;
    const gpu = globalThis.gardenOpaqueGpuProbe;
    const context = gl.getContext();
    const canvas = gl.domElement;
    const light = scene.getObjectByName('Environment:SunDirectionalLight');
    if (!light) throw new Error('The dense fixture has no directional light');
    const lightPosition = light.position.clone();
    const originalPose = structuredClone(profile().gameCameraSnapshot);
    const debug = context.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = context.getParameter(
        debug?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER,
    );
    const timer = timing
        ? context.getExtension('EXT_disjoint_timer_query_webgl2')
        : null;
    const opaqueCanvas = () =>
        document.querySelector('canvas[data-garden-opaque-preview]');
    let active;
    let glSubmissions = 0;
    let pendingShadow = false;

    function pathPose(phase) {
        const angle = 2 * Math.PI * phase;
        const x = 0.7 * Math.sin(angle);
        const z = 0.5 * Math.sin(2 * angle);
        const shift = ([px, py, pz]) => [px + x, py, pz + z];
        return {
            ...originalPose,
            position: shift(originalPose.position),
            target: shift(originalPose.target),
        };
    }

    function cameraCommand(detail) {
        window.dispatchEvent(
            new CustomEvent('gredice:game-profile-camera-restore-command', {
                detail,
            }),
        );
    }

    function setLight(step) {
        light.position.copy(lightPosition);
        if (step > 0) {
            light.position.x += step % 2 ? 8 : -11;
            light.position.z += step % 2 ? -11 : 6;
        }
        light.updateMatrixWorld(true);
        light.shadow.needsUpdate = true;
        gl.shadowMap.needsUpdate = true;
        pendingShadow = true;
    }

    // Camera-dependent visibility proxies can reorder compiled buffers while
    // retaining the same source drawables. Compare authored structure and use
    // the opaque renderer's fixed projection census and revision separately.
    function inventory() {
        const packets = [];
        scene.traverse((object) => {
            if (
                !object.isMesh ||
                !object.name.startsWith('StaticRenderPacket:') ||
                object.name.includes(':fallback:')
            )
                return;
            const { geometry, material } = object;
            packets.push(
                JSON.stringify([
                    object.name,
                    material.type,
                    geometry.getAttribute('position').count,
                    geometry.getIndex()?.count ?? null,
                    object.authoredCount ?? object.count ?? 1,
                    object.castShadow,
                    object.receiveShadow,
                ]),
            );
        });
        return packets.sort();
    }

    function inspect() {
        const output = opaqueCanvas();
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        return {
            route: {
                ...document.querySelector('main[data-game-profile-mode]')
                    .dataset,
            },
            backend: canvas.dataset.gardenOpaqueRenderer,
            meshes: Number(canvas.dataset.gardenOpaqueMeshes),
            census: canvas.dataset.gardenOpaqueCensus
                ? JSON.parse(canvas.dataset.gardenOpaqueCensus)
                : null,
            lightCount: Number(canvas.dataset.gardenOpaqueLights),
            shadowLightCount: Number(canvas.dataset.gardenOpaqueShadowLights),
            revision: canvas.dataset.gardenOpaqueRevision ?? null,
            fallback: canvas.dataset.gardenOpaqueFallback ?? null,
            activity: globalThis.gardenActivityWitness?.snapshot(),
            activityStep: canvas.dataset.gardenActivityStep,
            adapter: gpu.adapter,
            glRenderer,
            outputVisible: Boolean(
                output && getComputedStyle(output).display !== 'none',
            ),
            viewport: [innerWidth, innerHeight],
            backing: output ? [output.width, output.height] : null,
            dpr: devicePixelRatio,
            camera: {
                position: camera.position.toArray(),
                zoom: camera.zoom,
                projection: camera.projectionMatrix.toArray(),
                world: camera.matrixWorld.toArray(),
            },
            light: {
                position: light.position.toArray(),
                target: light.target.position.toArray(),
                world: light.matrixWorld.toArray(),
                shadow: {
                    map: light.shadow.mapSize.toArray(),
                    camera: light.shadow.camera.projectionMatrix.toArray(),
                    world: light.shadow.camera.matrixWorld.toArray(),
                },
            },
            population: [
                profile().profileGardenStackCount,
                profile().profileGardenBlockCount,
            ],
            runtime: profile().runtimeFrameLoop,
            geometryRevision: profile().sceneGeometryRevision ?? null,
            geometryPending: profile().sceneGeometryPending ?? null,
            packets: inventory(),
        };
    }

    const render = gl.render;
    gl.render = function (...args) {
        const frame = gpu.frame;
        const session = active;
        if (session) {
            session.webglCalls++;
            if (args[0] === scene) session.sourceWebglCalls++;
        }
        const start = frame ? performance.now() : 0;
        const presents = gl.getRenderTarget() === null;
        const query =
            session && frame && timer && presents
                ? context.createQuery()
                : null;
        if (query) context.beginQuery(timer.TIME_ELAPSED_EXT, query);
        try {
            return render.apply(this, args);
        } finally {
            if (query) {
                context.endQuery(timer.TIME_ELAPSED_EXT);
                session.glQueries.push({ frame: frame.index, query });
            }
            if (presents) glSubmissions++;
            if (frame) {
                const elapsed = performance.now() - start;
                frame.glRenders++;
                frame.glRenderMs += elapsed;
                if (presents) frame.glSubmittedAt = performance.now();
            }
        }
    };

    const store = scene.__r3f.root;
    root.internal.subscribe(
        {
            current: () => {
                if (!active) return;
                const frame = {
                    index: active.frames.length,
                    beganAt: performance.now(),
                    glRenders: 0,
                    glRenderMs: 0,
                    glSubmittedAt: null,
                    gpuQueueSubmissions: 0,
                    gpuEncodeStart: null,
                    gpuSubmittedAt: null,
                    gpuPasses: 0,
                    shadowRequested: pendingShadow,
                    activity: activity ? {} : undefined,
                };
                pendingShadow = false;
                gpu.frame = frame;
                active.frames.push(frame);
                queueMicrotask(() => {
                    frame.endedAt = performance.now();
                    frame.backend = canvas.dataset.gardenOpaqueRenderer;
                    if (activity)
                        frame.activityStep = Number(
                            canvas.dataset.gardenActivityStep,
                        );
                    frame.projectionRevision =
                        canvas.dataset.gardenOpaqueRevision;
                    gpu.frame = null;
                });
            },
        },
        -1000,
        store,
    );

    async function readGlQueries(queries) {
        const result = {
            available: Boolean(timer),
            disjoint: false,
            pending: 0,
            samples: [],
        };
        if (queries.length === 0) return result;
        context.flush();
        let pending = queries;
        const deadline = performance.now() + 3000;
        while (pending.length && performance.now() < deadline) {
            result.disjoint ||= context.getParameter(timer.GPU_DISJOINT_EXT);
            pending = pending.filter(({ frame, query }) => {
                if (
                    !context.getQueryParameter(
                        query,
                        context.QUERY_RESULT_AVAILABLE,
                    )
                )
                    return true;
                result.samples.push({
                    frame,
                    ns: context.getQueryParameter(query, context.QUERY_RESULT),
                });
                context.deleteQuery(query);
                return false;
            });
            if (pending.length)
                await new Promise((resolve) => setTimeout(resolve, 16));
        }
        for (const { query } of pending) context.deleteQuery(query);
        result.pending = pending.length;
        return result;
    }

    async function readGpuQueries() {
        const timestamps = gpu.timestamps;
        gpu.timestamps = null;
        const result = {
            available: Boolean(timestamps),
            untracked: timestamps?.untracked ?? 0,
            samples: [],
        };
        if (!timestamps) return result;
        const { querySet, samples } = timestamps;
        if (samples.length === 0) {
            querySet.destroy();
            return result;
        }
        const size = samples.length * 16;
        const device = gpu.device;
        const resolved = device.createBuffer({
            size,
            usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
        });
        const readback = device.createBuffer({
            size,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        try {
            const encoder = device.createCommandEncoder();
            encoder.resolveQuerySet(
                querySet,
                0,
                samples.length * 2,
                resolved,
                0,
            );
            encoder.copyBufferToBuffer(resolved, 0, readback, 0, size);
            device.queue.submit([encoder.finish()]);
            await readback.mapAsync(GPUMapMode.READ);
            const values = new BigUint64Array(readback.getMappedRange());
            result.samples = samples.map(({ frame, scope, index }) => ({
                frame,
                scope,
                beginNs: values[index].toString(),
                endNs: values[index + 1].toString(),
                ns: Number(values[index + 1] - values[index]),
            }));
            return result;
        } finally {
            readback.destroy();
            resolved.destroy();
            querySet.destroy();
        }
    }

    async function animate(duration, { record = false, refresh = false } = {}) {
        if (record) {
            if (timer) context.getParameter(timer.GPU_DISJOINT_EXT);
            active = {
                frames: [],
                commands: [],
                glQueries: [],
                webglCalls: 0,
                sourceWebglCalls: 0,
            };
            if (timing && gpu.device?.features.has('timestamp-query')) {
                const size = 2048;
                gpu.timestamps = {
                    size,
                    querySet: gpu.device.createQuerySet({
                        type: 'timestamp',
                        count: size,
                    }),
                    samples: [],
                    untracked: 0,
                };
            }
        }
        const session = active;
        let start;
        let lightStep = 0;
        const firstStep = Number(canvas.dataset.gardenActivityStep);
        const steps = Math.round((duration * 60) / 1000);
        if (activity && !Number.isInteger(firstStep))
            throw new Error('Missing activity clock');
        await new Promise((resolve) => {
            function tick(timestamp) {
                start ??= timestamp;
                const elapsed = timestamp - start;
                const advanced =
                    Number(canvas.dataset.gardenActivityStep) - firstStep;
                if (activity && elapsed > duration * 8 + 8000) {
                    resolve();
                    return;
                }
                if (session) session.commands.push({ timestamp, lightStep });
                if (activity ? advanced >= steps : elapsed >= duration) {
                    resolve();
                    return;
                }
                const phase = activity ? advanced / steps : elapsed / duration;
                const step = refresh
                    ? 1 + Math.floor((phase * duration) / 250)
                    : 0;
                if (step !== lightStep) {
                    setLight(step);
                    lightStep = step;
                }
                if (activity)
                    window.dispatchEvent(
                        new CustomEvent('gredice:profile-activity-advance', {
                            detail: firstStep + advanced + 1,
                        }),
                    );
                cameraCommand(pathPose(phase));
                requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
        });
        active = undefined;
        if (
            activity &&
            Number(canvas.dataset.gardenActivityStep) !== firstStep + steps
        ) {
            throw new Error('Activity did not complete the matched trajectory');
        }
        if (!session) return;
        session.webgl = await readGlQueries(session.glQueries);
        session.webgpu = await readGpuQueries();
        delete session.glQueries;
        return session;
    }

    async function place({ phase, lightStep = 0 }) {
        const wanted = phase === null ? originalPose : pathPose(phase);
        const before = glSubmissions + gpu.presented;
        setLight(lightStep);
        cameraCommand(wanted);
        const deadline = performance.now() + 4000;
        while (
            glSubmissions + gpu.presented - before < 2 &&
            performance.now() < deadline
        ) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
            if (glSubmissions + gpu.presented - before < 2)
                cameraCommand(wanted);
        }
        const result = inspect();
        if (
            glSubmissions + gpu.presented - before < 2 ||
            result.camera.position.some(
                (value, index) =>
                    Math.abs(value - wanted.position[index]) > 1e-6,
            ) ||
            Math.abs(result.camera.zoom - wanted.zoom) > 1e-6
        ) {
            throw new Error(
                'Requested screenshot pose did not receive two submissions',
            );
        }
        return result;
    }
    async function waitForStableProjection(quietMs = 700) {
        let signature = '';
        let stableSince = performance.now();
        const deadline = stableSince + 10_000;
        while (performance.now() < deadline) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
            const {
                gardenOpaqueRenderer,
                gardenOpaqueRevision,
                gardenOpaqueCensus,
            } = canvas.dataset;
            const pending = profile().sceneGeometryPending ?? 0;
            const next = JSON.stringify([
                gardenOpaqueRenderer,
                gardenOpaqueRevision,
                gardenOpaqueCensus,
                pending,
            ]);
            if (next !== signature) {
                signature = next;
                stableSince = performance.now();
            }
            if (
                pending === 0 &&
                gardenOpaqueRevision &&
                (gardenOpaqueRenderer === 'webgl' ||
                    gardenOpaqueRenderer === 'webgpu') &&
                performance.now() - stableSince >= quietMs
            )
                return inspect();
        }
        throw new Error(
            'Opaque projection did not settle at the requested pose',
        );
    }

    globalThis.gardenOpaqueBenchmark = {
        animate,
        inspect,
        place,
        waitForStableProjection,
    };
}
