import {
    DynamicDrawUsage,
    InstancedBufferGeometry,
    InstancedInterleavedBuffer,
    InterleavedBufferAttribute,
    type IUniform,
    Mesh,
    Vector2,
} from 'three';
import { createAutumnLeafGeometry } from './autumnLeafGeometry';
import { createAutumnLeafMaterial } from './autumnLeafMaterial';
import { createNativeAutumnLeafMotionMaterial } from './nativeAutumnLeafMotion';

const leafMotionVertex = /* glsl */ `
attribute vec4 leafSpawn;
attribute vec4 leafMotion;
attribute float leafPhase;
uniform float uAutumnLeafTime;
uniform vec2 uAutumnLeafWind;
uniform float uAutumnLeafWindClass;
uniform float uAutumnGustProgress;

// Three's default XYZ Euler rotation, applied to both the card and its normals.
mat3 autumnLeafRotation(vec3 angles) {
    vec3 c = cos(angles);
    vec3 s = sin(angles);
    return mat3(
        c.y * c.z, c.x * s.z + s.x * s.y * c.z, s.x * s.z - c.x * s.y * c.z,
        -c.y * s.z, c.x * c.z - s.x * s.y * s.z, s.x * c.z + c.x * s.y * s.z,
        s.y, -s.x * c.y, c.x * c.y
    );
}

// Keep the motion in sync with sampleAutumnLeaf and sampleAutumnGustLeaf.
void sampleLeafVertex(out vec3 center, out mat3 rotation, out float scale) {
    center = leafSpawn.xyz;
    center.xz += leafMotion.xy;
    float startRotation = leafMotion.z;
    float height = leafSpawn.w;
    if (height == 0.0) {
        float age = uAutumnGustProgress;
        center.xz += uAutumnLeafWind * age * (0.32 + uAutumnLeafWindClass * 0.16);
        center.x += sin(age * 12.0 + leafPhase * 6.0) * 0.025;
        center.y += sin(age * PI) * (0.06 + leafPhase * 0.09);
        rotation = autumnLeafRotation((startRotation + age * 8.0) * vec3(0.3, 1.0, 0.4));
        scale = max(0.0, min(0.85, min(age, 1.0 - age) * 8.0));
    } else {
        float age = fract(max(0.0, uAutumnLeafTime) / leafMotion.w + leafPhase);
        center.xz += uAutumnLeafWind * age * min(3.0, uAutumnLeafWindClass) * 0.65;
        center.x += sin(age * 17.0 + startRotation) * 0.12;
        center.y += height * (1.0 - age);
        center.z += cos(age * 11.0 + startRotation) * 0.09;
        rotation = autumnLeafRotation((startRotation + age * 8.0) * vec3(1.0, 0.7, 0.3));
        scale = min(1.0, min(age * 12.0, (1.0 - age) * 10.0));
        if (height == 0.5) scale *= 0.65;
    }
}
`;

export function createAutumnLeafMesh(capacity: number, webgpu = false) {
    const card = createAutumnLeafGeometry();
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(card.index);
    geometry.setAttribute('position', card.getAttribute('position'));
    geometry.setAttribute('normal', card.getAttribute('normal'));
    geometry.instanceCount = 0;

    // One upload on a layout change. Spawn height is zero for a ground gust.
    const stride = 12;
    const instanceData = new InstancedInterleavedBuffer(
        new Float32Array(capacity * stride),
        stride,
    ).setUsage(DynamicDrawUsage);
    const spawn = new InterleavedBufferAttribute(instanceData, 4, 0);
    const motion = new InterleavedBufferAttribute(instanceData, 4, 4);
    const phase = new InterleavedBufferAttribute(instanceData, 1, 8);
    const color = new InterleavedBufferAttribute(instanceData, 3, 9);
    geometry.setAttribute('leafSpawn', spawn);
    geometry.setAttribute('leafMotion', motion);
    geometry.setAttribute('leafPhase', phase);
    geometry.setAttribute('color', color);

    const time: IUniform<number> = { value: 0 };
    const wind: IUniform<Vector2> = { value: new Vector2() };
    const windClass: IUniform<number> = { value: 0 };
    const gustProgress: IUniform<number> = { value: 0 };
    // Keep the satin finish and existing up-bent shading for loose leaves.
    const material = webgpu
        ? createNativeAutumnLeafMotionMaterial(
              time,
              wind,
              windClass,
              gustProgress,
          )
        : createAutumnLeafMaterial({ vertexColors: true });
    if (!webgpu) {
        const applyLeafShading = material.onBeforeCompile;
        material.onBeforeCompile = (shader, renderer) => {
            applyLeafShading(shader, renderer);
            shader.uniforms.uAutumnLeafTime = time;
            shader.uniforms.uAutumnLeafWind = wind;
            shader.uniforms.uAutumnLeafWindClass = windClass;
            shader.uniforms.uAutumnGustProgress = gustProgress;
            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    `#include <common>\n${leafMotionVertex}`,
                )
                .replace(
                    '#include <beginnormal_vertex>',
                    `#include <beginnormal_vertex>
vec3 leafCenter;
mat3 leafRotation;
float leafScale;
sampleLeafVertex(leafCenter, leafRotation, leafScale);
objectNormal = leafRotation * objectNormal;`,
                )
                .replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
transformed = leafCenter + leafRotation * position * leafScale;`,
                );
        };
        material.customProgramCacheKey = () => 'gredice-autumn-leaf-motion';
    }

    const mesh = new Mesh(geometry, material);
    mesh.name = 'Weather:AutumnLeaves';
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};

    return {
        mesh,
        spawn,
        motion,
        phase,
        color,
        time,
        wind,
        windClass,
        gustProgress,
        upload(count: number) {
            if (count === 0) return;
            instanceData.clearUpdateRanges();
            instanceData.addUpdateRange(0, count * stride);
            instanceData.needsUpdate = true;
        },
    };
}
