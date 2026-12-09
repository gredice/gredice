/** Rasterize the production and prototype draw spans through one depth pipeline. */
export async function createDepthWitness({
    device,
    code,
    sizes,
    drawSlots,
    commands,
    outputBytes,
    vertices,
    encodeCulling,
}) {
    const cpuIndirect = device.createBuffer({
        size: outputBytes,
        usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST,
    });
    const depthModule = device.createShaderModule({ code });
    const depthErrors = (
        await depthModule.getCompilationInfo()
    ).messages.filter((message) => message.type === 'error');
    if (depthErrors.length > 0) {
        throw new Error(
            depthErrors.map((message) => message.message).join('; '),
        );
    }

    const vertexBuffer = device.createBuffer({
        size: vertices.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(vertexBuffer, 0, vertices);
    const depthPipeline = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: {
            module: depthModule,
            entryPoint: 'vertex',
            buffers: [
                {
                    arrayStride: 12,
                    attributes: [
                        { shaderLocation: 0, offset: 0, format: 'float32x3' },
                    ],
                },
            ],
        },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: {
            format: 'depth32float',
            depthWriteEnabled: true,
            depthCompare: 'less',
        },
    });
    const views = sizes.map(([width, height], view) => {
        const matrix = device.createBuffer({
            size: 64,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const bind = device.createBindGroup({
            layout: depthPipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: matrix } }],
        });
        const texture = device.createTexture({
            size: [width, height],
            format: 'depth32float',
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
        const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
        const read = device.createBuffer({
            size: bytesPerRow * height,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        function bundle(buffer) {
            const encoder = device.createRenderBundleEncoder({
                colorFormats: [],
                depthStencilFormat: 'depth32float',
            });
            encoder.setPipeline(depthPipeline);
            encoder.setBindGroup(0, bind);
            encoder.setVertexBuffer(0, vertexBuffer);
            for (const info of drawSlots)
                encoder.drawIndirect(
                    buffer,
                    (view * drawSlots.length + info.slot) * 16,
                );
            return encoder.finish();
        }
        return {
            width,
            height,
            matrix,
            texture,
            bytesPerRow,
            read,
            cpuBundle: bundle(cpuIndirect),
            gpuBundle: bundle(commands),
        };
    });

    function drawDepth(encoder, view, bundle) {
        const pass = encoder.beginRenderPass({
            colorAttachments: [],
            depthStencilAttachment: {
                view: view.texture.createView(),
                depthClearValue: 1,
                depthLoadOp: 'clear',
                depthStoreOp: 'store',
            },
        });
        pass.executeBundles([bundle]);
        pass.end();
    }

    async function readDepth(pose, viewIndex, reference) {
        const view = views[viewIndex];
        device.queue.writeBuffer(view.matrix, 0, pose.matrices[viewIndex]);
        const encoder = device.createCommandEncoder();
        if (reference) {
            device.queue.writeBuffer(cpuIndirect, 0, reference);
        } else {
            encodeCulling(encoder, pose);
        }
        drawDepth(encoder, view, reference ? view.cpuBundle : view.gpuBundle);
        encoder.copyTextureToBuffer(
            { texture: view.texture, aspect: 'depth-only' },
            { buffer: view.read, bytesPerRow: view.bytesPerRow },
            [view.width, view.height],
        );
        device.queue.submit([encoder.finish()]);
        await view.read.mapAsync(GPUMapMode.READ);
        try {
            return new Float32Array(view.read.getMappedRange().slice(0));
        } finally {
            view.read.unmap();
        }
    }

    function depthThumbnail(depth, view) {
        const height = 192;
        const width = Math.round((height * view.width) / view.height);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        const image = context.createImageData(width, height);
        let min = 1;
        let max = 0;
        for (const value of depth) {
            if (value >= 1) continue;
            min = Math.min(min, value);
            max = Math.max(max, value);
        }
        const span = max - min || 1;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const px = Math.floor(((x + 0.5) * view.width) / width);
                const py = Math.floor(((y + 0.5) * view.height) / height);
                const value = depth[py * (view.bytesPerRow / 4) + px];
                const gray =
                    value >= 1
                        ? 250
                        : Math.round(25 + (170 * (value - min)) / span);
                const index = (y * width + x) * 4;
                image.data.set([gray, gray, gray, 255], index);
            }
        }
        context.putImageData(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
    }

    return { views, drawDepth, readDepth, depthThumbnail };
}
