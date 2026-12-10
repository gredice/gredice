/**
 * Allocate a fixed static-packet snapshot and encode indirect culling for a
 * camera and an optional directional shadow view. The caller owns the GPU
 * device, encoder, and submissions.
 *
 * The tables use the WGSL Packet, Range, and vec4f layouts. Ranges address a
 * retained non-indexed triangle stream. Each packet owns one full-draw slot
 * followed by one slot per source range. A camera-only dispatch keeps the
 * previous shadow commands available for reuse.
 *
 * @param {{
 *     device: GPUDevice,
 *     code: string,
 *     packets: Uint32Array<ArrayBuffer>,
 *     spheres: Float32Array<ArrayBuffer>,
 *     ranges: Uint32Array<ArrayBuffer>,
 *     slots: number,
 * }} snapshot
 */
export async function createStaticPacketCuller({
    device,
    code,
    packets,
    spheres,
    ranges,
    slots,
}) {
    const packetCount = packets.length / 8;
    const sphereCount = spheres.length / 4;
    const rangeCount = ranges.length / 4;
    if (
        !(packets instanceof Uint32Array) ||
        !(spheres instanceof Float32Array) ||
        !(ranges instanceof Uint32Array) ||
        !Number.isInteger(packetCount) ||
        !Number.isInteger(sphereCount) ||
        !Number.isInteger(rangeCount) ||
        packetCount < 1 ||
        !Number.isSafeInteger(slots) ||
        slots < packetCount
    ) {
        throw new Error('Invalid static packet culling tables');
    }

    let nextSlot = 0;
    for (let offset = 0; offset < packets.length; offset += 8) {
        const [sphereStart, groups, rangeStart, sources, slot] =
            packets.subarray(offset, offset + 5);
        if (
            groups > 32 ||
            sphereStart + groups > sphereCount ||
            rangeStart + sources > rangeCount ||
            slot !== nextSlot
        ) {
            throw new Error('Invalid static packet culling bounds or slots');
        }
        nextSlot += sources + 1;
        for (let index = rangeStart; index < rangeStart + sources; index++) {
            if (ranges[index * 4 + 2] >= groups) {
                throw new Error('Static packet range has no visibility group');
            }
        }
    }
    if (nextSlot !== slots) {
        throw new Error('Static packet culling slot count is inconsistent');
    }

    const owned = [];
    function allocate(size, usage) {
        const buffer = device.createBuffer({ size, usage });
        owned.push(buffer);
        return buffer;
    }

    function upload(data) {
        const buffer = allocate(
            Math.max(16, data.byteLength),
            GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        );
        if (data.byteLength) device.queue.writeBuffer(buffer, 0, data);
        return buffer;
    }

    function destroy() {
        for (const buffer of owned) buffer.destroy();
        owned.length = 0;
    }

    try {
        const module = device.createShaderModule({ code });
        const messages = (await module.getCompilationInfo()).messages;
        const errors = messages.filter((message) => message.type === 'error');
        if (errors.length > 0) {
            throw new Error(
                errors.map((message) => message.message).join('\n'),
            );
        }
        const pipeline = await device.createComputePipelineAsync({
            layout: 'auto',
            compute: { module, entryPoint: 'cull' },
        });
        const planeBuffer = allocate(
            48 * Float32Array.BYTES_PER_ELEMENT,
            GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        );
        const commandBytes = slots * 2 * 16;
        const commands = allocate(
            commandBytes,
            GPUBufferUsage.STORAGE |
                GPUBufferUsage.INDIRECT |
                GPUBufferUsage.COPY_SRC,
        );
        const bindings = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                planeBuffer,
                upload(packets),
                upload(spheres),
                upload(ranges),
                commands,
            ].map((buffer, binding) => ({ binding, resource: { buffer } })),
        });

        return {
            commands,
            commandBytes,
            destroy,
            /** @param {GPUCommandEncoder} encoder @param {Float32Array<ArrayBuffer>} planes */
            encode(encoder, planes, viewCount = 2) {
                if (
                    (viewCount !== 1 && viewCount !== 2) ||
                    !(planes instanceof Float32Array) ||
                    planes.length < viewCount * 24
                ) {
                    throw new Error('Invalid static packet culling frusta');
                }
                device.queue.writeBuffer(
                    planeBuffer,
                    0,
                    planes,
                    0,
                    viewCount * 24,
                );
                const pass = encoder.beginComputePass();
                pass.setPipeline(pipeline);
                pass.setBindGroup(0, bindings);
                pass.dispatchWorkgroups(Math.ceil(packetCount / 32), viewCount);
                pass.end();
            },
        };
    } catch (error) {
        destroy();
        throw error;
    }
}
