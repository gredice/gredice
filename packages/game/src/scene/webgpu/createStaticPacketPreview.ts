/// <reference types="@webgpu/types" />

import {
    type Camera,
    type DirectionalLight,
    Frustum,
    Matrix4,
    Vector3,
} from 'three';
import { createStaticPacketCuller } from './staticPacketCuller.mjs';
import { staticPacketCullShader } from './staticPacketCullShader.mjs';
import { staticPacketPreviewShader } from './staticPacketPreviewShader';
import type { buildStaticPacketSnapshot } from './staticPacketSnapshot';

const depthFormat = 'depth32float';
const vertices: GPUVertexBufferLayout = {
    arrayStride: 28,
    attributes: [
        { shaderLocation: 0, offset: 0, format: 'float32x3' },
        { shaderLocation: 1, offset: 12, format: 'float32x4' },
    ],
};

export async function createStaticPacketPreview(
    device: GPUDevice,
    context: GPUCanvasContext,
    format: GPUTextureFormat,
    shadowSize: number,
) {
    const module = device.createShaderModule({
        code: staticPacketPreviewShader,
    });
    const depthStencil: GPUDepthStencilState = {
        format: depthFormat,
        depthWriteEnabled: true,
        depthCompare: 'less',
    };
    const [mainPipeline, shadowPipeline] = await Promise.all([
        device.createRenderPipelineAsync({
            label: 'Garden static packet color',
            layout: 'auto',
            vertex: { module, entryPoint: 'cameraVertex', buffers: [vertices] },
            fragment: {
                module,
                entryPoint: 'cameraFragment',
                targets: [{ format }],
            },
            depthStencil,
        }),
        device.createRenderPipelineAsync({
            label: 'Garden static packet shadows',
            layout: 'auto',
            vertex: { module, entryPoint: 'shadowVertex', buffers: [vertices] },
            depthStencil,
        }),
    ]);
    const uniforms = device.createBuffer({
        size: 144,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const shadow = device.createTexture({
        size: [shadowSize, shadowSize],
        format: depthFormat,
        usage:
            GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const shadowView = shadow.createView();
    const mainBindings = device.createBindGroup({
        layout: mainPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniforms } },
            { binding: 1, resource: shadowView },
            {
                binding: 2,
                resource: device.createSampler({
                    compare: 'less-equal',
                    minFilter: 'linear',
                    magFilter: 'linear',
                }),
            },
        ],
    });
    const shadowBindings = device.createBindGroup({
        layout: shadowPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniforms } }],
    });
    const uniformData = new Float32Array(36);
    const planes = new Float32Array(48);
    const frustum = new Frustum();
    const cameraMatrix = new Matrix4();
    const lightMatrix = new Matrix4();
    const lastLightMatrix = new Matrix4();
    const direction = new Vector3();
    const target = new Vector3();
    let depth: GPUTexture | undefined;
    let depthView: GPUTextureView | undefined;
    const writeFrustum = (matrix: Matrix4, camera: Camera, offset: number) => {
        frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem);
        for (const plane of frustum.planes) {
            plane.normal.toArray(planes, offset);
            planes[offset + 3] = plane.constant;
            offset += 4;
        }
    };

    return {
        async upload(
            snapshot: NonNullable<ReturnType<typeof buildStaticPacketSnapshot>>,
        ) {
            const culler = await createStaticPacketCuller({
                device,
                code: staticPacketCullShader,
                ...snapshot,
            });
            let geometry: GPUBuffer | undefined;
            try {
                geometry = device.createBuffer({
                    size: snapshot.vertices.byteLength,
                    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
                });
                device.queue.writeBuffer(geometry, 0, snapshot.vertices);
                function bundle(buffer: GPUBuffer, shadowPass: boolean) {
                    const encoder = device.createRenderBundleEncoder({
                        colorFormats: shadowPass ? [] : [format],
                        depthStencilFormat: depthFormat,
                    });
                    encoder.setPipeline(
                        shadowPass ? shadowPipeline : mainPipeline,
                    );
                    encoder.setBindGroup(
                        0,
                        shadowPass ? shadowBindings : mainBindings,
                    );
                    encoder.setVertexBuffer(0, buffer);
                    const first = shadowPass ? snapshot.slots : 0;
                    for (
                        let slot = first;
                        slot < first + snapshot.slots;
                        slot++
                    ) {
                        encoder.drawIndirect(culler.commands, slot * 16);
                    }
                    return encoder.finish();
                }
                const mainBundle = bundle(geometry, false);
                const shadowBundle = bundle(geometry, true);
                let shadowReady = false;
                return {
                    draw(camera: Camera, light: DirectionalLight | undefined) {
                        const canvasTexture = context.getCurrentTexture();
                        const { width, height } = canvasTexture;
                        if (
                            !depth ||
                            depth.width !== width ||
                            depth.height !== height
                        ) {
                            depth?.destroy();
                            depth = device.createTexture({
                                size: [width, height],
                                usage: GPUTextureUsage.RENDER_ATTACHMENT,
                                format: depthFormat,
                            });
                            depthView = depth.createView();
                        }
                        if (!depthView) return false;

                        cameraMatrix.multiplyMatrices(
                            camera.projectionMatrix,
                            camera.matrixWorldInverse,
                        );
                        cameraMatrix.toArray(uniformData, 0);
                        writeFrustum(cameraMatrix, camera, 0);
                        let updateShadow = false;
                        const shadowCamera = light?.shadow.camera;
                        if (
                            light &&
                            shadowCamera &&
                            light.castShadow &&
                            shadowSize > 1
                        ) {
                            light.shadow.updateMatrices(light);
                            lightMatrix.multiplyMatrices(
                                shadowCamera.projectionMatrix,
                                shadowCamera.matrixWorldInverse,
                            );
                            lightMatrix.toArray(uniformData, 16);
                            updateShadow =
                                !shadowReady ||
                                !lastLightMatrix.equals(lightMatrix);
                            if (updateShadow)
                                writeFrustum(lightMatrix, shadowCamera, 24);
                        }
                        if (light) {
                            direction.setFromMatrixPosition(light.matrixWorld);
                            target.setFromMatrixPosition(
                                light.target.matrixWorld,
                            );
                            direction.sub(target).normalize();
                        } else direction.set(0.3, 0.9, 0.3).normalize();
                        direction.toArray(uniformData, 32);
                        uniformData[35] = Number(
                            Boolean(light?.castShadow && shadowSize > 1),
                        );
                        device.queue.writeBuffer(uniforms, 0, uniformData);

                        const encoder = device.createCommandEncoder();
                        culler.encode(encoder, planes, updateShadow ? 2 : 1);
                        if (updateShadow) {
                            const pass = encoder.beginRenderPass({
                                colorAttachments: [],
                                depthStencilAttachment: {
                                    view: shadowView,
                                    depthClearValue: 1,
                                    depthLoadOp: 'clear',
                                    depthStoreOp: 'store',
                                },
                            });
                            pass.executeBundles([shadowBundle]);
                            pass.end();
                        }
                        const pass = encoder.beginRenderPass({
                            colorAttachments: [
                                {
                                    view: canvasTexture.createView(),
                                    clearValue: {
                                        r: 0.16,
                                        g: 0.23,
                                        b: 0.25,
                                        a: 1,
                                    },
                                    loadOp: 'clear',
                                    storeOp: 'store',
                                },
                            ],
                            depthStencilAttachment: {
                                view: depthView,
                                depthClearValue: 1,
                                depthLoadOp: 'clear',
                                depthStoreOp: 'discard',
                            },
                        });
                        pass.executeBundles([mainBundle]);
                        pass.end();
                        device.queue.submit([encoder.finish()]);
                        if (updateShadow) {
                            lastLightMatrix.copy(lightMatrix);
                            shadowReady = true;
                        }
                        return true;
                    },
                    destroy() {
                        geometry?.destroy();
                        culler.destroy();
                    },
                };
            } catch (error) {
                geometry?.destroy();
                culler.destroy();
                throw error;
            }
        },
        destroy() {
            depth?.destroy();
            shadow.destroy();
            uniforms.destroy();
        },
    };
}
