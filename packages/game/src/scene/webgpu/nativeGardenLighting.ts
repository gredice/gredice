import {
    AmbientLight,
    DirectionalLight,
    HemisphereLight,
    type Scene,
} from 'three';
import { Fn } from 'three/tsl';
import {
    ConvertNode,
    MeshStandardNodeMaterial,
    type Node,
    type NodeBuilder,
    WebGPURenderer,
} from 'three/webgpu';
import { applyNativeCloudShadowToLight } from './nativeCloudShadow';
import { createOpaquePreviewLighting } from './opaquePreviewLighting';

const rendererLighting = new WeakMap<
    WebGPURenderer,
    ReturnType<typeof createOpaquePreviewLighting>
>();
const boundMaterials = new WeakSet<MeshStandardNodeMaterial>();

export function nativeGardenSnowLight(
    normal: Node<'vec3'>,
    snow: Node<'vec3'>,
) {
    return new ConvertNode<'vec3'>(
        Fn((builder) => {
            const lighting =
                builder.renderer instanceof WebGPURenderer
                    ? rendererLighting.get(builder.renderer)
                    : undefined;
            return lighting?.snowLight(normal, snow) ?? snow;
        })(),
        'vec3',
    );
}

function bindGardenLighting(material: MeshStandardNodeMaterial) {
    if (boundMaterials.has(material)) return;
    boundMaterials.add(material);
    const setupLightingModel = material.setupLightingModel;
    material.setupLightingModel = function (builder?: NodeBuilder) {
        const model = setupLightingModel.call(this);
        if (!builder) return model;
        const renderer = builder.renderer;
        if (!(renderer instanceof WebGPURenderer)) return model;
        const lighting = rendererLighting.get(renderer);
        if (!lighting) return model;

        // Match the WebGL sky rim. The fill lights contribute diffuse light only.
        model.indirectRadiance = () => {};
        const ambientOcclusion = model.ambientOcclusion;
        model.ambientOcclusion = function (lightingBuilder) {
            // The authored veil, terrain tint and rim run before AO. The
            // cloud tint applies to reflected light after AO and before
            // emission, fog and tone mapping.
            lighting.applyDiffuse(lightingBuilder, material);
            ambientOcclusion.call(this, lightingBuilder);
            applyNativeCloudShadowToLight(renderer, lightingBuilder);
        };
        return model;
    };
}

export function configureNativeGardenLighting(
    renderer: WebGPURenderer,
    scene: Scene,
) {
    const lighting = createOpaquePreviewLighting();
    rendererLighting.set(renderer, lighting);
    const library = renderer.library;
    const fromMaterial = library.fromMaterial;
    library.fromMaterial = function (source) {
        const material = fromMaterial.call(this, source);
        if (material instanceof MeshStandardNodeMaterial)
            bindGardenLighting(material);
        return material;
    };

    let hemisphere: HemisphereLight | undefined;
    let key: DirectionalLight | undefined;
    let ambient: AmbientLight | undefined;
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (...args) {
        before.apply(this, args);
        if (scene.overrideMaterial) return;
        if (!hemisphere?.parent) {
            const object = scene.getObjectByName('Environment:HemisphereLight');
            hemisphere = object instanceof HemisphereLight ? object : undefined;
        }
        if (!key?.parent) {
            const object = scene.getObjectByName(
                'Environment:SunDirectionalLight',
            );
            key = object instanceof DirectionalLight ? object : undefined;
        }
        if (!ambient?.parent) {
            const object = scene.getObjectByName('Environment:AmbientLight');
            ambient = object instanceof AmbientLight ? object : undefined;
        }
        lighting.update(hemisphere, key, ambient);
    };
}
