import {
    BufferGeometry,
    Camera,
    Float32BufferAttribute,
    type IUniform,
    LinearFilter,
    Mesh,
    MirroredRepeatWrapping,
    NoBlending,
    Scene,
    ShaderMaterial,
    type Texture,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';

/*
 * The lawn's light and dark patches are thresholds over four layers of
 * domain-warped noise. Working the layers out costs up to 18 four-octave
 * noise lookups, and that took more than half of the GPU time of a garden
 * frame. The pattern never moves, so each renderer draws the layers into one
 * small texture and the ground reads them with a single lookup.
 *
 * Nothing depends on the texture. Until it is drawn, and after the graphics
 * context is lost, the ground works the same pattern out itself.
 */

/**
 * World height the lawn's pattern is read at: the top of a lawn at floor
 * level. The noise has three dimensions and the texture two, so a raised or
 * sloping lawn wears the patches of the floor below it.
 */
export const grassPatchHeight = 0.4;

/**
 * Side of the square of lawn that the texture covers, in world units, centred
 * on the origin. The pattern mirrors at its edges and goes on from there.
 */
export const grassPatchSpan = 32;

/** Texels along a side: 16 for each world unit, 1 MB in all. */
export const grassPatchFieldSize = 512;

/** How wide the soft edge of a patch is, in units of the noise field. */
const grassPatchEdge = 0.04;

/** The field range that a texel stores, centred on the middle of the edge. */
const grassPatchFieldRange = 0.5;

function glsl(value: number) {
    return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/** Value noise shared by every ground pattern and the wet patches. */
export const groundPatchNoiseFunctions = `
float groundPatchHash(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}

float groundPatchNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);

    float n000 = groundPatchHash(i + vec3(0.0, 0.0, 0.0));
    float n100 = groundPatchHash(i + vec3(1.0, 0.0, 0.0));
    float n010 = groundPatchHash(i + vec3(0.0, 1.0, 0.0));
    float n110 = groundPatchHash(i + vec3(1.0, 1.0, 0.0));
    float n001 = groundPatchHash(i + vec3(0.0, 0.0, 1.0));
    float n101 = groundPatchHash(i + vec3(1.0, 0.0, 1.0));
    float n011 = groundPatchHash(i + vec3(0.0, 1.0, 1.0));
    float n111 = groundPatchHash(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);

    return mix(nxy0, nxy1, u.z);
}

float groundPatchFbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 4; i++) {
        value += groundPatchNoise(p) * amplitude;
        p = p * 2.03 + vec3(13.7, 19.1, 7.3);
        amplitude *= 0.5;
    }

    return value;
}
`;

/** The four noise layers of the lawn, for the ground and for the texture. */
const grassPatchFieldFunctions = `
const vec4 grassPatchThresholds = vec4(0.62, 0.65, 0.65, 0.68);

float grassPatchField(vec3 p, float scale, float threshold, float seed) {
    vec2 warp = vec2(
        groundPatchFbm(p * vec3(scale * 0.34, 0.08, scale * 0.42) + vec3(seed, 1.7, seed * 1.9)),
        groundPatchFbm(p * vec3(scale * 0.4, 0.08, scale * 0.32) + vec3(seed * 2.3, 4.1, seed))
    ) - 0.5;
    vec3 warpedP = p + vec3(warp.x * 2.8, 0.0, warp.y * 2.8);
    float largeNoise = groundPatchFbm(
        warpedP * vec3(scale, 0.1, scale * 0.92) + vec3(seed * 0.7, 2.0, seed * 1.3)
    );
    // Each octave is in [0, 1] and their weights sum to 0.9375.
    // Even an upper bound of 1 for the mid layer rules out most grass pixels.
    const float largeWeight = 0.76;
    const float midWeight = 0.24;
    if (largeNoise * largeWeight + midWeight < threshold) {
        return 0.0;
    }
    float midNoise = groundPatchFbm(
        warpedP * vec3(scale * 1.75, 0.12, scale * 1.55) + vec3(seed * 1.6, 5.0, seed * 0.4)
    );

    return largeNoise * largeWeight + midNoise * midWeight;
}

// Large light, mid light, large dark and mid dark patches. A layer that
// cannot reach its threshold may return 0 instead of its field.
vec4 grassPatchFields(vec2 position, vec4 thresholds) {
    vec3 p = vec3(position.x, ${glsl(grassPatchHeight)}, position.y);
    vec2 flow = vec2(
        groundPatchFbm(p * vec3(0.34, 0.1, 0.34) + vec3(4.2, 1.7, 0.0)),
        groundPatchFbm(p * vec3(0.32, 0.1, 0.38) + vec3(12.7, 3.4, 8.1))
    ) - 0.5;
    vec3 grassP = p + vec3(flow.x * 0.72, 0.0, flow.y * 0.72);

    return vec4(
        grassPatchField(grassP + vec3(1.7, 0.0, 4.3), 0.34, thresholds.x, 3.0),
        grassPatchField(grassP + vec3(7.4, 0.0, 2.1), 0.5, thresholds.y, 11.0),
        grassPatchField(grassP + vec3(5.6, 0.0, 8.2), 0.38, thresholds.z, 23.0),
        grassPatchField(grassP + vec3(10.1, 0.0, 3.8), 0.54, thresholds.w, 31.0)
    );
}
`;

/**
 * `vec2 grassPatchMasks(vec2 worldXz)`: the lawn's light and dark masks, in
 * either shader stage. Needs `groundPatchNoiseFunctions` before it.
 */
export const grassPatchMasksFunction = `
uniform sampler2D uGrassPatchFields;
uniform float uGrassPatchFieldsReady;
${grassPatchFieldFunctions}
vec2 grassPatchMasks(vec2 worldXz) {
    vec4 layers;
    if (uGrassPatchFieldsReady > 0.5) {
        vec4 fields = textureLod(uGrassPatchFields, worldXz / ${glsl(grassPatchSpan)} + 0.5, 0.0);
        layers = smoothstep(${glsl(0.5 - grassPatchEdge / grassPatchFieldRange / 2)}, ${glsl(0.5 + grassPatchEdge / grassPatchFieldRange / 2)}, fields);
    } else {
        // Mirror the position as the texture's wrapping does.
        vec2 position = ${glsl(grassPatchSpan / 2)} - abs(mod(worldXz + ${glsl(grassPatchSpan / 2)}, ${glsl(grassPatchSpan * 2)}) - ${glsl(grassPatchSpan)});
        vec4 fields = grassPatchFields(position, grassPatchThresholds);
        layers = smoothstep(grassPatchThresholds, grassPatchThresholds + ${glsl(grassPatchEdge)}, fields);
    }
    float lightMask = max(layers.x * 0.82, layers.y * 0.58);
    float darkMask = max(layers.z * 0.62, layers.w * 0.44);

    return vec2(lightMask, darkMask * (1.0 - lightMask * 0.82));
}
`;

type GrassPatchFieldUniforms = {
    uGrassPatchFields: { value: Texture | null };
    uGrassPatchFieldsReady: { value: 0 | 1 };
};

const states = new WeakMap<
    object,
    { uniforms: GrassPatchFieldUniforms; wanted: boolean }
>();

function readState(renderer: object) {
    const known = states.get(renderer);
    if (known) return known;
    const uniforms: GrassPatchFieldUniforms = {
        uGrassPatchFields: { value: null },
        uGrassPatchFieldsReady: { value: 0 },
    };
    const created = { uniforms, wanted: false };
    states.set(renderer, created);
    return created;
}

/**
 * Binds the uniforms of `grassPatchMasksFunction`. A texture belongs to one
 * renderer and a material may not, so every ground material that a renderer
 * compiles shares that renderer's uniforms. `lawn` marks a material that
 * shows the pattern; without one the texture is never drawn.
 */
export function bindGrassPatchFields(
    uniforms: Record<string, IUniform>,
    renderer: object,
    lawn: boolean,
) {
    const state = readState(renderer);
    state.wanted ||= lawn;
    Object.assign(uniforms, state.uniforms);
}

function createFieldPass() {
    const target = new WebGLRenderTarget(
        grassPatchFieldSize,
        grassPatchFieldSize,
        {
            depthBuffer: false,
            generateMipmaps: false,
            magFilter: LinearFilter,
            minFilter: LinearFilter,
            wrapS: MirroredRepeatWrapping,
            wrapT: MirroredRepeatWrapping,
        },
    );
    target.texture.name = 'GrassPatchFields';

    // One triangle that covers the whole target.
    const geometry = new BufferGeometry();
    geometry.setAttribute(
        'position',
        new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    const material = new ShaderMaterial({
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
        fragmentShader: `${groundPatchNoiseFunctions}${grassPatchFieldFunctions}
void main() {
    vec2 position = (gl_FragCoord.xy / ${glsl(grassPatchFieldSize)} - 0.5) * ${glsl(grassPatchSpan)};
    // Thresholds of 0 keep the layers from stopping early.
    vec4 fields = grassPatchFields(position, vec4(0.0));
    vec4 edgeCentre = grassPatchThresholds + ${glsl(grassPatchEdge / 2)};
    gl_FragColor = (fields - edgeCentre) / ${glsl(grassPatchFieldRange)} + 0.5;
}
`,
        name: 'GrassPatchFields',
        toneMapped: false,
        vertexShader: `
void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new Scene();
    scene.add(mesh);

    return {
        camera: new Camera(),
        disposeShader() {
            geometry.dispose();
            material.dispose();
        },
        linked: false,
        scene,
        target,
    };
}

type FieldRenderer = Pick<WebGLRenderer, 'compileAsync' | 'render'> & {
    getContext(): { isContextLost(): boolean };
    getRenderTarget(): WebGLRenderTarget | null;
    setRenderTarget(target: WebGLRenderTarget | null): void;
    xr: { isPresenting: boolean };
};

/**
 * Draws a renderer's lawn texture. Call `update` before each frame: it starts
 * once a lawn has been compiled and lets the shader link in the background,
 * so no frame waits for it.
 */
export function createGrassPatchFieldPainter(renderer: FieldRenderer) {
    const state = readState(renderer);
    const { uGrassPatchFields, uGrassPatchFieldsReady } = state.uniforms;
    let pass: ReturnType<typeof createFieldPass> | undefined;

    function intoTarget(target: WebGLRenderTarget, draw: () => void) {
        const previousTarget = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        try {
            draw();
        } finally {
            renderer.setRenderTarget(previousTarget);
        }
    }

    function link() {
        const started = createFieldPass();
        pass = started;
        // Three keys a program on the kind of target it draws into.
        intoTarget(started.target, () => {
            void renderer
                .compileAsync(started.scene, started.camera)
                .then(() => {
                    started.linked = true;
                });
        });
    }

    return {
        /** Lets go of the texture, or of the attempt to draw it. */
        reset() {
            uGrassPatchFieldsReady.value = 0;
            uGrassPatchFields.value = null;
            pass?.disposeShader();
            pass?.target.dispose();
            pass = undefined;
        },
        update() {
            if (
                uGrassPatchFieldsReady.value ||
                !state.wanted ||
                renderer.xr.isPresenting ||
                renderer.getContext().isContextLost()
            ) {
                return;
            }
            if (!pass) {
                link();
                return;
            }
            if (!pass.linked) return;
            const { camera, scene, target } = pass;
            intoTarget(target, () => renderer.render(scene, camera));
            pass.disposeShader();
            uGrassPatchFields.value = target.texture;
            uGrassPatchFieldsReady.value = 1;
        },
    };
}
