export const staticPacketPreviewShader = `
struct View {
    camera: mat4x4f,
    light: mat4x4f,
    lightDirection: vec3f,
    shadowsEnabled: f32,
}

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var shadowMap: texture_depth_2d;
@group(0) @binding(2) var shadowSampler: sampler_comparison;

// About 0.1 world units across Garden's 2000-unit orthographic depth range.
const shadowDepthBias: f32 = 0.00005;

fn webGpuClip(clip: vec4f) -> vec4f {
    return vec4f(clip.xy, (clip.z + clip.w) * 0.5, clip.w);
}

@vertex
fn shadowVertex(@location(0) position: vec3f) -> @builtin(position) vec4f {
    return webGpuClip(view.light * vec4f(position, 1));
}

struct Varyings {
    @builtin(position) clip: vec4f,
    @location(0) world: vec3f,
    @location(1) color: vec4f,
}

@vertex
fn cameraVertex(@location(0) position: vec3f, @location(1) color: vec4f) -> Varyings {
    return Varyings(webGpuClip(view.camera * vec4f(position, 1)), position, color);
}

@fragment
fn cameraFragment(input: Varyings, @builtin(front_facing) front: bool) -> @location(0) vec4f {
    let normal = normalize(cross(dpdy(input.world), dpdx(input.world))) * select(-1.0, 1.0, front);
    let sunlight = clamp(dot(normal, view.lightDirection), 0.0, 1.0);
    var visibility = 1.0;
    if (view.shadowsEnabled * input.color.a > 0.5) {
        let clip = webGpuClip(view.light * vec4f(input.world, 1));
        let ndc = clip.xyz / clip.w;
        let uv = ndc.xy * vec2f(0.5, -0.5) + vec2f(0.5);
        if (all(uv >= vec2f(0)) && all(uv <= vec2f(1)) && ndc.z >= 0.0 && ndc.z <= 1.0) {
            visibility = textureSampleCompareLevel(shadowMap, shadowSampler, uv, ndc.z - shadowDepthBias);
        }
    }
    let shaded = clamp(input.color.rgb * (0.50 + sunlight * visibility * 0.50), vec3f(0), vec3f(1));
    let srgb = select(shaded * 12.92, 1.055 * pow(shaded, vec3f(1.0 / 2.4)) - 0.055, shaded > vec3f(0.0031308));
    return vec4f(srgb, 1);
}
`;
