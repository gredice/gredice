import {
    type AmbientLight,
    Color,
    type DirectionalLight,
    type HemisphereLight,
    MeshStandardMaterial,
    NoToneMapping,
    SRGBColorSpace,
    Vector3,
} from 'three';
import {
    If,
    mix,
    normalView,
    normalWorld,
    positionViewDirection,
    positionWorld,
    renderGroup,
    renderOutput,
    smoothstep,
    uniform,
    vec3,
} from 'three/tsl';
import {
    MeshStandardNodeMaterial,
    Node,
    type NodeBuilder,
    PhysicalLightingModel,
} from 'three/webgpu';
import {
    gameShadeVeil,
    gameSurfaceGradient,
    gameToneMapping,
} from '../gameArtStyle';
import { skyRimStrength } from '../skyRimShaderChunk';
import {
    weatherSnowLightFloor,
    weatherSnowLightTint,
    weatherSnowSunlitGain,
} from '../weatherSurfaceMaterial';

const lumaWeights = [0.2126, 0.7152, 0.0722] as const;

// Match the precision of the constants in the Garden's GLSL chunks.
function shaderConstant(value: number) {
    return Number(value.toFixed(4));
}

function shadeVeilTint(tint: readonly [number, number, number], lift: number) {
    const [red, green, blue] = tint;
    const luminance =
        red * lumaWeights[0] + green * lumaWeights[1] + blue * lumaWeights[2];
    return vec3(
        shaderConstant((red / luminance) * lift),
        shaderConstant((green / luminance) * lift),
        shaderConstant((blue / luminance) * lift),
    );
}

function isColorNode(
    value: unknown,
    builder: NodeBuilder,
): value is Node<'vec3'> {
    return value instanceof Node && value.getNodeType(builder) === 'vec3';
}

function getReflectedDiffuse(builder: NodeBuilder) {
    const { context } = builder;
    if (
        !context ||
        typeof context !== 'object' ||
        !('reflectedLight' in context)
    ) {
        return;
    }
    const { reflectedLight } = context;
    if (
        reflectedLight &&
        typeof reflectedLight === 'object' &&
        'directDiffuse' in reflectedLight &&
        isColorNode(reflectedLight.directDiffuse, builder) &&
        'indirectDiffuse' in reflectedLight &&
        isColorNode(reflectedLight.indirectDiffuse, builder)
    ) {
        return {
            directDiffuse: reflectedLight.directDiffuse,
            indirectDiffuse: reflectedLight.indirectDiffuse,
        };
    }
}

function createLightUniforms() {
    return {
        hemisphereEnabled: uniform(0).setGroup(renderGroup),
        sky: uniform(new Vector3()).setGroup(renderGroup),
        ground: uniform(new Vector3()).setGroup(renderGroup),
        key: uniform(new Vector3()).setGroup(renderGroup),
        keyDirection: uniform(new Vector3(0, 1, 0)).setGroup(renderGroup),
        ambient: uniform(new Vector3()).setGroup(renderGroup),
        hemisphereDirection: uniform(new Vector3(0, 1, 0)).setGroup(
            renderGroup,
        ),
    };
}

type LightUniforms = ReturnType<typeof createLightUniforms>;

type NightLight = Record<'keep' | 'lift', readonly [number, number, number]>;

const nightLights = new WeakMap<MeshStandardNodeMaterial, NightLight>();

/**
 * Dims a material's diffuse light at night, after the veil and the rim, as
 * the water block shader does (`waterNightLight`).
 */
export function setGardenNightLight(
    material: MeshStandardNodeMaterial,
    nightLight: NightLight,
) {
    nightLights.set(material, nightLight);
}

function applyGardenDiffuseLighting(
    builder: NodeBuilder,
    gardenLights: LightUniforms,
    useSurfaceGradient: boolean,
    nightLight?: NightLight,
) {
    const reflected = getReflectedDiffuse(builder);
    if (reflected) {
        const { directDiffuse, indirectDiffuse } = reflected;

        if (useSurfaceGradient) {
            const gradient = gameSurfaceGradient;
            const height = smoothstep(
                shaderConstant(gradient.floorHeight),
                shaderConstant(gradient.floorHeight + gradient.span),
                positionWorld.y,
            );
            const weight = smoothstep(
                gradient.upFacingEnd,
                gradient.upFacingStart,
                normalWorld.y,
            )
                .oneMinus()
                .mul(
                    smoothstep(
                        gradient.fadeIn[0],
                        gradient.fadeIn[1],
                        positionWorld.y,
                    ),
                );
            const tint = mix(
                vec3(1),
                mix(
                    vec3(...gradient.baseTint),
                    vec3(...gradient.topTint),
                    height,
                ),
                weight,
            ).toVar();
            directDiffuse.mulAssign(tint);
            indirectDiffuse.mulAssign(tint);
        }

        const { hemisphereEnabled, sky, ground, key, hemisphereDirection } =
            gardenLights;
        If(hemisphereEnabled.greaterThan(0), () => {
            const veil = gameShadeVeil;
            const luma = vec3(...lumaWeights);
            const blue = ground.b
                .sub(ground.r.max(ground.g))
                .div(ground.b.max(0.0001));
            const night = smoothstep(
                veil.blueStart,
                veil.blueEnd,
                blue,
            ).toVar();
            const skyLuma = sky.dot(luma).max(0.0001).toVar();
            const keyShare = key.dot(luma).div(skyLuma);
            const amount = night.max(
                smoothstep(veil.keyShareStart, veil.keyShareEnd, keyShare),
            );
            const directLuma = directDiffuse.dot(luma).toVar();
            const totalLuma = directLuma.add(indirectDiffuse.dot(luma));
            const shade = amount
                .mul(
                    smoothstep(
                        veil.directStart,
                        veil.directEnd,
                        directLuma.div(totalLuma.max(0.0001)),
                    ).oneMinus(),
                )
                .toVar();

            const veilColor = new Color(veil.color);
            const periwinkle = vec3(
                shaderConstant(veilColor.r),
                shaderConstant(veilColor.g),
                shaderConstant(veilColor.b),
            );

            // Night grade of the faces the key reaches, with the periwinkle
            // screened against the light already there.
            const lit = night.mul(shade.oneMinus()).toVar();
            If(lit.greaterThan(0), () => {
                const litTint = mix(
                    vec3(1),
                    shadeVeilTint(veil.night.lit.tint, veil.night.lit.lift),
                    lit,
                ).toVar();
                directDiffuse.mulAssign(litTint);
                indirectDiffuse.mulAssign(litTint);
                indirectDiffuse.addAssign(
                    periwinkle
                        .mul(skyLuma.mul(veil.night.lit.strength).mul(lit))
                        .mul(
                            directDiffuse
                                .add(indirectDiffuse)
                                .saturate()
                                .oneMinus(),
                        ),
                );
            });

            If(shade.greaterThan(0), () => {
                // By day a cast shadow on an up-facing face takes its own
                // tint, on the key light left in it too, and no periwinkle.
                const top = smoothstep(veil.upStart, veil.upEnd, normalWorld.y)
                    .mul(night.oneMinus())
                    .toVar();
                const tint = mix(
                    mix(
                        shadeVeilTint(veil.day.tint, veil.day.lift),
                        shadeVeilTint(veil.day.top.tint, veil.day.top.lift),
                        top,
                    ),
                    shadeVeilTint(veil.night.tint, veil.night.lift),
                    night,
                );
                const strength = mix(
                    top.oneMinus().mul(veil.day.strength),
                    veil.night.strength,
                    night,
                );
                directDiffuse.mulAssign(
                    mix(
                        vec3(1),
                        shadeVeilTint(veil.day.top.tint, 1),
                        shade.mul(top),
                    ),
                );
                indirectDiffuse.mulAssign(mix(vec3(1), tint, shade));
                indirectDiffuse.addAssign(
                    periwinkle.mul(skyLuma.mul(strength).mul(shade)),
                );
            });

            const facing = normalView
                .dot(positionViewDirection)
                .saturate()
                .toVar();
            const up = normalWorld.dot(hemisphereDirection);
            const rim = facing
                .oneMinus()
                .pow(3)
                .mul(smoothstep(0, 0.08, facing))
                .mul(smoothstep(-0.15, 0.65, up));
            indirectDiffuse.addAssign(sky.mul(rim.mul(skyRimStrength)));

            if (nightLight) {
                const keep = mix(
                    vec3(1),
                    vec3(...nightLight.keep),
                    night,
                ).toVar();
                directDiffuse.mulAssign(keep);
                indirectDiffuse.mulAssign(keep);
                indirectDiffuse.addAssign(vec3(...nightLight.lift).mul(night));
            }
        });
    }
}

class GardenPreviewLightingModel extends PhysicalLightingModel {
    constructor(
        private readonly gardenLights: LightUniforms,
        private readonly useSurfaceGradient: boolean,
    ) {
        super();
    }

    override indirectRadiance() {
        // The garden supplies its own sky rim instead of r188's fill reflections.
    }

    override ambientOcclusion(builder: NodeBuilder) {
        applyGardenDiffuseLighting(
            builder,
            this.gardenLights,
            this.useSurfaceGradient,
        );
        super.ambientOcclusion(builder);
    }
}

class GardenPreviewNodeMaterial extends MeshStandardNodeMaterial {
    constructor(
        private readonly gardenLights: LightUniforms,
        private readonly useSurfaceGradient: boolean,
        private readonly displayOutput: boolean,
    ) {
        super();
    }

    override setupLightingModel() {
        return new GardenPreviewLightingModel(
            this.gardenLights,
            this.useSurfaceGradient,
        );
    }

    override setupOutput(builder: NodeBuilder, value: Node) {
        if (!this.displayOutput) return super.setupOutput(builder, value);
        // WebGL tones/encodes each fragment before fog, alpha blending, and
        // MSAA resolve. Matching that order matters on tiny, colourful wings.
        const display = renderOutput(
            value,
            this.toneMapped ? gameToneMapping : NoToneMapping,
            SRGBColorSpace,
        );
        display.premultipliedAlpha = false;
        return super.setupOutput(builder, display);
    }

    override customProgramCacheKey() {
        return `${super.customProgramCacheKey()}:garden-surface-gradient=${this.useSurfaceGradient}:display-output=${this.displayOutput}`;
    }
}

export function createOpaquePreviewLighting(displayOutput = false) {
    const lightUniforms = createLightUniforms();
    const target = new Vector3();

    return {
        displayOutput,
        applyDiffuse(builder: NodeBuilder, material: MeshStandardNodeMaterial) {
            applyGardenDiffuseLighting(
                builder,
                lightUniforms,
                material.defines?.GREDICE_NO_SURFACE_GRADIENT !== true,
                nightLights.get(material),
            );
        },
        snowLight(normal: Node<'vec3'>, snow: Node<'vec3'>) {
            const {
                hemisphereDirection,
                sky,
                ground,
                ambient,
                key,
                keyDirection,
            } = lightUniforms;
            const fill = mix(
                ground,
                sky,
                normal.dot(hemisphereDirection).mul(0.5).add(0.5),
            );
            const light = ambient
                .add(fill)
                .add(key.mul(normal.dot(keyDirection).max(0)));
            const neutral = mix(
                vec3(light.dot(vec3(...lumaWeights))),
                light,
                weatherSnowLightTint,
            );
            return snow
                .mul(neutral.div(Math.PI * weatherSnowSunlitGain))
                .max(snow.mul(weatherSnowLightFloor));
        },
        createMaterial(source: MeshStandardMaterial): MeshStandardNodeMaterial {
            const defines = source.defines;
            const useSurfaceGradient =
                !defines ||
                !('GREDICE_NO_SURFACE_GRADIENT' in defines) ||
                defines.GREDICE_NO_SURFACE_GRADIENT === false;
            const material = new GardenPreviewNodeMaterial(
                lightUniforms,
                useSurfaceGradient,
                displayOutput,
            );
            MeshStandardMaterial.prototype.copy.call(material, source);
            return material;
        },
        update(
            hemisphere: HemisphereLight | undefined,
            directional: DirectionalLight | undefined,
            ambient?: AmbientLight,
        ) {
            lightUniforms.hemisphereEnabled.value = hemisphere?.visible ? 1 : 0;
            if (hemisphere?.visible) {
                const { color, groundColor, intensity } = hemisphere;
                lightUniforms.sky.value
                    .set(color.r, color.g, color.b)
                    .multiplyScalar(intensity);
                lightUniforms.ground.value
                    .set(groundColor.r, groundColor.g, groundColor.b)
                    .multiplyScalar(intensity);
                hemisphere
                    .getWorldPosition(lightUniforms.hemisphereDirection.value)
                    .normalize();
            } else {
                lightUniforms.sky.value.set(0, 0, 0);
                lightUniforms.ground.value.set(0, 0, 0);
            }
            lightUniforms.ambient.value.set(0, 0, 0);
            if (ambient?.visible) {
                lightUniforms.ambient.value
                    .set(ambient.color.r, ambient.color.g, ambient.color.b)
                    .multiplyScalar(ambient.intensity);
            }
            if (directional?.visible) {
                const { color, intensity } = directional;
                lightUniforms.key.value
                    .set(color.r, color.g, color.b)
                    .multiplyScalar(intensity);
                directional
                    .getWorldPosition(lightUniforms.keyDirection.value)
                    .sub(directional.target.getWorldPosition(target))
                    .normalize();
            } else {
                lightUniforms.key.value.set(0, 0, 0);
            }
        },
    };
}
