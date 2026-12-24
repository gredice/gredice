import {
    AlwaysDepth,
    BackSide,
    BufferGeometry,
    CustomBlending,
    DoubleSide,
    Float32BufferAttribute,
    FrontSide,
    GLSL3,
    Group,
    LessDepth,
    LessEqualDepth,
    Material,
    Mesh,
    NoBlending,
    NormalBlending,
    Object3D,
    OneFactor,
    RawShaderMaterial,
    type ShaderMaterialParameters,
    type Side,
    SrcAlphaFactor,
    type Texture,
    ZeroFactor,
} from 'three';
import { readStillGroundPatchValues } from '../entities/helpers/groundPatchMaterial';
import { getMaterialShaderHooksWithoutCloudShadowAttenuation } from './cloudShadowAttenuation';
import { hasStaticRenderPacketVisibilityCallbacks } from './compiler/staticRenderPacketVisibility';
import {
    type MaterialShaderHooks,
    readStillMaterialOverlay,
} from './inactiveMaterialShader';
import { isStaticOpaqueSceneCacheMaterialEligible } from './staticOpaqueSceneCacheState';

export type StaticOpaqueSceneCacheReplay = {
    dispose: () => void;
    estimatedBytes: number;
    mesh: Mesh<BufferGeometry, Material>;
    scene: Group;
    submissionCount: number;
    triangleCount: number;
};

function isSupportedSide(side: number): side is Side {
    return side === FrontSide || side === BackSide || side === DoubleSide;
}

const noShaderValues: readonly number[] = [];

// Known shaders are matched by the identity of their callbacks, so any other
// custom shader still fails closed.
function readStillShaderValues(
    hooks: MaterialShaderHooks,
): readonly number[] | undefined {
    if (
        hooks.onBeforeCompile === Material.prototype.onBeforeCompile &&
        hooks.customProgramCacheKey === Material.prototype.customProgramCacheKey
    ) {
        return noShaderValues;
    }
    const overlay = readStillMaterialOverlay(hooks);
    if (!overlay) return readStillGroundPatchValues(hooks);
    const values = readStillShaderValues(overlay.source);
    return values && [...values, ...overlay.values];
}

/**
 * The values the material's shader draws with that can change while the
 * material keeps its version: the look of a capture depends on them. Undefined
 * when no capture can hold the material, because its shader is unknown or it
 * changes from frame to frame.
 */
export function readStaticOpaqueSceneCacheShaderValues(material: Material) {
    return readStillShaderValues(
        getMaterialShaderHooksWithoutCloudShadowAttenuation(material),
    );
}

// This runs for every cached mesh in every frame, so it reads properties
// directly.
export function isStaticOpaqueSceneCacheReplayMaterialEligible(
    material: Material & {
        displacementMap?: Texture | null;
        isMeshBasicMaterial?: boolean;
        isMeshLambertMaterial?: boolean;
        isMeshPhongMaterial?: boolean;
        isMeshStandardMaterial?: boolean;
        isMeshToonMaterial?: boolean;
        wireframe?: boolean;
    },
) {
    const clippingPlanes = material.clippingPlanes;
    const supportedBuiltInMaterial =
        material.isMeshBasicMaterial === true ||
        material.isMeshLambertMaterial === true ||
        material.isMeshPhongMaterial === true ||
        material.isMeshStandardMaterial === true ||
        material.isMeshToonMaterial === true;

    return (
        supportedBuiltInMaterial &&
        material.alphaTest <= 0 &&
        !material.alphaHash &&
        material.blending === NormalBlending &&
        (clippingPlanes === null || clippingPlanes.length === 0) &&
        material.depthFunc === LessEqualDepth &&
        !material.polygonOffset &&
        !material.displacementMap &&
        material.wireframe !== true &&
        isSupportedSide(material.side) &&
        readStaticOpaqueSceneCacheShaderValues(material) !== undefined
    );
}

// Chunks share materials. Eligibility can change without a version bump,
// so share only the checks from this traversal, never from an earlier frame.
export function createStaticOpaqueSceneCacheEligibilityCheck() {
    const eligible = new Set<Material>();
    const checkMaterial = (material: Material) => {
        if (eligible.has(material)) return true;
        if (
            !isStaticOpaqueSceneCacheMaterialEligible(material) ||
            !isStaticOpaqueSceneCacheReplayMaterialEligible(material)
        )
            return false;
        eligible.add(material);
        return true;
    };
    return (object: Object3D) => isReplayMeshEligible(object, checkMaterial);
}

export function isStaticOpaqueSceneCacheReplayEligible(object: Object3D) {
    return isReplayMeshEligible(
        object,
        isStaticOpaqueSceneCacheReplayMaterialEligible,
    );
}

function isReplayMeshEligible(
    object: Object3D & {
        geometry?: BufferGeometry;
        isBatchedMesh?: boolean;
        isMesh?: boolean;
        isSkinnedMesh?: boolean;
        material?: Material | Material[];
        morphTargetInfluences?: number[];
    },
    checkMaterial: (material: Material) => boolean,
) {
    if (
        object.isMesh !== true ||
        object.isBatchedMesh === true ||
        object.isSkinnedMesh === true ||
        Array.isArray(object.morphTargetInfluences) ||
        (object.onBeforeRender !== Object3D.prototype.onBeforeRender &&
            !hasStaticRenderPacketVisibilityCallbacks(object))
    ) {
        return false;
    }

    const { geometry, material } = object;
    const position =
        geometry instanceof BufferGeometry
            ? geometry.getAttribute('position')
            : undefined;
    if (
        !position ||
        !Number.isFinite(position.itemSize) ||
        position.itemSize < 3
    )
        return false;
    if (!Array.isArray(material)) {
        return material?.isMaterial === true && checkMaterial(material);
    }
    if (material.length === 0) return false;
    for (const entry of material) {
        if (entry?.isMaterial !== true || !checkMaterial(entry)) return false;
    }
    return true;
}

// All passes are raw shaders. Three adds the number of lights to the key of
// any other program, and a capture draws them without the garden's lights, so a
// link made ahead in the garden's scene would be the wrong one.
const fragmentPrecision = `
    precision highp float;
    precision highp int;
    precision highp sampler2D;
`;

const fullscreenVertexShader = `
    in vec3 position;
    out float layer;

    void main() {
        layer = position.z;
        gl_Position = vec4(position.xy, 0.0, 1.0);
    }
`;

/** Triangles over the whole canvas. The z of each names the layer it draws. */
function createFullscreenMesh(material: Material, layers = 1) {
    const position = Array.from({ length: layers }, (_, layer) => [
        [-1, 3, layer],
        [-1, -1, layer],
        [3, -1, layer],
    ]).flat(2);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.name = material.name;
    return mesh;
}

function createFullscreenPass(material: Material) {
    const mesh = createFullscreenMesh(material);
    return {
        dispose: () => {
            mesh.geometry.dispose();
            material.dispose();
        },
        mesh,
    };
}

/**
 * An outline pixel can hold two static surfaces: the near one, and the one
 * behind it in the samples the near one leaves free. The resolved color mixes
 * the two, and the resolved depth is that of a single sample. Live content
 * between them, such as water over a pond's bed, must cover only the samples
 * behind. So the capture marks those samples in alpha, and the replay draws
 * the pixel as two layers, each with its own depth and share of the samples.
 */
function buildLayerFunctions(samples: number) {
    return `
    uniform sampler2D cacheDepth;
    const float cacheSamples = ${samples.toFixed(1)};
    // The alpha of a marked sample. All other covered samples hold 1.
    const float behindMark = 1.0 / (cacheSamples + 1.0);
    const float emptyDepth = 0.9999999;

    // The pixels around one and itself, numbered row by row.
    const int samePixel = 4;

    ivec2 pixelAround(ivec2 pixel, int index) {
        return clamp(
            pixel + ivec2(index % 3, index / 3) - 1,
            ivec2(0),
            textureSize(cacheDepth, 0) - 1
        );
    }

    float depthAround(ivec2 pixel, int index) {
        return texelFetch(cacheDepth, pixelAround(pixel, index), 0).r;
    }
`;
}

const stepPixelFunction = `
    // The pixel beside this one that holds another surface, or this one. A
    // slope goes on at the other side of the pixel, a step does not.
    int stepPixel(ivec2 pixel, float depth) {
        int found = samePixel;
        float largest = 0.0;
        for (int before = 0; before < samePixel; before++) {
            int after = 8 - before;
            vec2 around =
                vec2(depthAround(pixel, before), depthAround(pixel, after));
            vec2 change =
                (around - depth) * vec2(lessThan(around, vec2(emptyDepth)));
            vec2 slope = max(-sign(change) * change.yx, 0.0);
            change = abs(change) *
                vec2(greaterThan(abs(change), slope * 4.0 + 0.000001));
            if (change.x > largest) {
                found = before;
                largest = change.x;
            }
            if (change.y > largest) {
                found = after;
                largest = change.y;
            }
        }
        return found;
    }
`;

const layerSamplesFunction = `
    uniform sampler2D cacheBaseColor;

    // How many samples hold the near surface, and how many the one behind it.
    vec2 layerSamples(float alpha) {
        float sum = alpha * cacheSamples;
        float near = floor(sum + behindMark * 0.5);
        return vec2(near, floor((sum - near) / behindMark + 0.5));
    }
`;

/**
 * Marks the samples behind a near surface. Draw it over a finished capture,
 * into the same multisampled target: the depth test picks the samples, and
 * the blending lowers their alpha alone.
 */
export function createStaticOpaqueSceneCacheMarker({
    depthTexture,
    samples,
}: {
    depthTexture: Texture;
    samples: number;
}) {
    return createFullscreenPass(
        new RawShaderMaterial({
            blendDst: OneFactor,
            blendDstAlpha: SrcAlphaFactor,
            blending: CustomBlending,
            blendSrc: ZeroFactor,
            blendSrcAlpha: ZeroFactor,
            depthFunc: LessDepth,
            depthWrite: false,
            fragmentShader: `
                ${fragmentPrecision}
                out vec4 mark;
                ${buildLayerFunctions(samples)}
                ${stepPixelFunction}

                void main() {
                    ivec2 pixel = ivec2(gl_FragCoord.xy);
                    float depth = texelFetch(cacheDepth, pixel, 0).r;
                    int beside = stepPixel(pixel, depth);
                    if (depth >= emptyDepth || beside == samePixel) {
                        discard;
                    }
                    // Between the two surfaces, near the one of this depth.
                    gl_FragDepth =
                        mix(depth, depthAround(pixel, beside), 0.25);
                    mark = vec4(behindMark);
                }
            `,
            glslVersion: GLSL3,
            name: 'StaticOpaqueSceneCache.Marker',
            toneMapped: false,
            uniforms: { cacheDepth: { value: depthTexture } },
            vertexShader: fullscreenVertexShader,
        }),
    );
}

/**
 * Finds where the replay reads the depth and the color of the other surface
 * of an outline pixel. That takes many reads, so do it once per capture. Draw
 * it after the marker, over a texture of the same size: it writes alpha alone.
 */
export function createStaticOpaqueSceneCacheFinder({
    colorTexture,
    depthTexture,
    samples,
}: {
    colorTexture: Texture;
    depthTexture: Texture;
    samples: number;
}) {
    return createFullscreenPass(
        new RawShaderMaterial({
            blendDst: OneFactor,
            blendDstAlpha: ZeroFactor,
            blending: CustomBlending,
            blendSrc: ZeroFactor,
            blendSrcAlpha: OneFactor,
            depthTest: false,
            depthWrite: false,
            fragmentShader: `
                ${fragmentPrecision}
                out vec4 found;
                ${buildLayerFunctions(samples)}
                ${stepPixelFunction}
                ${layerSamplesFunction}

                // The pixel around this one that holds the most of a surface.
                int surfacePixel(ivec2 pixel, float depth, float margin) {
                    int found = samePixel;
                    float most = 0.0;
                    for (int index = 0; index < 9; index++) {
                        ivec2 around = pixelAround(pixel, index);
                        vec2 held = layerSamples(
                            texelFetch(cacheBaseColor, around, 0).a
                        );
                        float share = held.y > 0.0 ? held.y : held.x;
                        if (
                            share > most &&
                            abs(depthAround(pixel, index) - depth) < margin
                        ) {
                            found = index;
                            most = share;
                        }
                    }
                    return found;
                }

                void main() {
                    ivec2 pixel = ivec2(gl_FragCoord.xy);
                    vec2 held = layerSamples(
                        texelFetch(cacheBaseColor, pixel, 0).a
                    );
                    float depth = texelFetch(cacheDepth, pixel, 0).r;
                    bool layered = held.x > 0.0 && held.y > 0.0;
                    int beside = samePixel;
                    int behind = samePixel;
                    if (
                        layered ||
                        (held.x + held.y > 0.0 && depth >= emptyDepth)
                    ) {
                        beside = stepPixel(pixel, depth);
                    }
                    if (layered) {
                        float besideDepth = depthAround(pixel, beside);
                        behind = surfacePixel(
                            pixel,
                            max(depth, besideDepth),
                            abs(besideDepth - depth) * 0.25
                        );
                    }
                    found = vec4(float(beside * 9 + behind) / 255.0);
                }
            `,
            glslVersion: GLSL3,
            name: 'StaticOpaqueSceneCache.Finder',
            toneMapped: false,
            uniforms: {
                cacheBaseColor: { value: colorTexture },
                cacheDepth: { value: depthTexture },
            },
            vertexShader: fullscreenVertexShader,
        }),
    );
}

/**
 * Draws a capture between the sky and the live scene. It must not blend, not
 * even in its outlines: a tile-based GPU would then shade all of the sky under
 * the garden first. So the alpha that picks the samples of an outline stays in
 * them, and whoever draws this has to make the canvas opaque again.
 */
export function createStaticOpaqueSceneCacheReplay({
    colorFunction,
    colorTexture,
    depthTexture,
    finderTexture,
    samples,
    uniforms,
}: {
    /**
     * GLSL that defines `vec3 replayColor(vec3 cachedColor, ivec2 pixel,
     * float cachedDepth, float share)`: the color of a pixel in this frame. The
     * capture covers only this share of the pixel, and the rest of it is black
     * in a resolved texture. `cachedColor` is already without that black.
     */
    colorFunction: string;
    colorTexture: Texture;
    depthTexture: Texture;
    /** Its alpha is the work of the finder. */
    finderTexture: Texture;
    samples: number;
    uniforms?: ShaderMaterialParameters['uniforms'];
}): StaticOpaqueSceneCacheReplay {
    const material = new RawShaderMaterial({
        alphaToCoverage: true,
        blending: NoBlending,
        depthFunc: AlwaysDepth,
        fragmentShader: `
            ${fragmentPrecision}
            in float layer;
            out vec4 replayed;
            uniform sampler2D cacheFinder;
            ${buildLayerFunctions(samples)}
            ${layerSamplesFunction}
            ${colorFunction}

            void main() {
                bool behindLayer = layer > 0.5;
                ivec2 pixel = ivec2(gl_FragCoord.xy);
                vec4 cached = texelFetch(cacheBaseColor, pixel, 0);
                if (cached.a == 0.0 || (behindLayer && cached.a == 1.0)) {
                    discard;
                }
                float depth = texelFetch(cacheDepth, pixel, 0).r;
                // Nearly every pixel is all one surface.
                if (cached.a == 1.0) {
                    gl_FragDepth = depth;
                    replayed =
                        vec4(replayColor(cached.rgb, pixel, depth, 1.0), 1.0);
                    return;
                }

                vec2 held = layerSamples(cached.a);
                float covered = held.x + held.y;
                float share = covered / cacheSamples;
                bool layered = covered == cacheSamples && held.x * held.y > 0.0;
                if (behindLayer && !layered) {
                    discard;
                }
                int found = int(texelFetch(cacheFinder, pixel, 0).a * 255.0 + 0.5);
                float besideDepth = depthAround(pixel, found / 9);
                float nearDepth = min(depth, besideDepth);
                vec3 color =
                    replayColor(cached.rgb / share, pixel, nearDepth, share);
                if (!layered) {
                    gl_FragDepth = nearDepth;
                    replayed = vec4(color, share);
                    return;
                }

                float behindDepth = max(depth, besideDepth);
                ivec2 behindPixel = pixelAround(pixel, found % 9);
                vec4 behindCached = texelFetch(cacheBaseColor, behindPixel, 0);
                vec2 behindHeld = layerSamples(behindCached.a);
                float behindPixelShare =
                    max(behindHeld.x + behindHeld.y, 1.0) / cacheSamples;
                vec3 behind = replayColor(
                    behindCached.rgb / behindPixelShare,
                    behindPixel,
                    behindDepth,
                    behindPixelShare
                );
                // The two layers still add up to the resolved color.
                float behindShare = held.y / cacheSamples;
                vec3 near = clamp(
                    (color - behind * behindShare) / (1.0 - behindShare),
                    0.0,
                    1.0
                );
                gl_FragDepth = behindLayer ? behindDepth : nearDepth;
                replayed = behindLayer
                    ? vec4(
                        (color - near * (1.0 - behindShare)) / behindShare,
                        behindShare
                    )
                    : vec4(near, 1.0);
            }
        `,
        glslVersion: GLSL3,
        name: 'StaticOpaqueSceneCache.Replay',
        toneMapped: false,
        uniforms: {
            ...uniforms,
            cacheBaseColor: { value: colorTexture },
            cacheDepth: { value: depthTexture },
            cacheFinder: { value: finderTexture },
        },
        vertexShader: fullscreenVertexShader,
    });
    const layers = 2;
    const mesh = createFullscreenMesh(material, layers);
    // SkyGradientBackground renders at -1000. Replay immediately after it so
    // the sky cannot erase cached color, but before ordinary scene geometry.
    mesh.renderOrder = -999;
    const scene = new Group();
    scene.name = 'StaticOpaqueSceneCache.ReplayRoot';
    scene.add(mesh);
    scene.updateMatrixWorld(true);

    return {
        // The mesh stays in its scene. A garden that Next.js hides draws with
        // this same replay when it returns.
        dispose: () => {
            mesh.geometry.dispose();
            material.dispose();
        },
        estimatedBytes: layers * 9 * Float32Array.BYTES_PER_ELEMENT,
        mesh,
        scene,
        submissionCount: 1,
        triangleCount: layers,
    };
}
