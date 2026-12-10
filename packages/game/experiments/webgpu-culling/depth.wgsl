@group(0) @binding(0) var<uniform> viewProjection: mat4x4f;

@vertex
fn vertex(@location(0) worldPosition: vec3f) -> @builtin(position) vec4f {
    let clip = viewProjection * vec4f(worldPosition, 1.0);
    // The exported pose uses Three's WebGL clip space.
    return vec4f(clip.xy, (clip.z + clip.w) * 0.5, clip.w);
}
