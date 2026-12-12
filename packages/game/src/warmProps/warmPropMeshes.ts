import {
    Color,
    ConeGeometry,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedMesh,
    MeshStandardMaterial,
    PlaneGeometry,
    ShaderMaterial,
} from 'three';
import { attribute, uv, varying, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { seasonalRoles } from '../scene/seasonalRoles';

// Unlit smoke in a tinted neutral, never plain grey: the ghost lilac role as
// linear RGB, which colorspace_fragment turns back into that on-screen colour.
const smokeColor = new Color(seasonalRoles.ghostLilac.screen).toArray();

export function createWarmPropMeshes(capacity: number, native = false) {
    const fireGeometry = new ConeGeometry(0.045, 0.14, 5);
    fireGeometry.translate(0, 0.07, 0);
    const fire = new InstancedMesh(
        fireGeometry,
        new MeshStandardMaterial({
            color: '#ffb344',
            emissive: '#ff741c',
            emissiveIntensity: 2,
            roughness: 1,
            toneMapped: false,
        }),
        capacity * 3,
    );
    fire.name = 'WarmProps:Fire';
    const smokeGeometry = new PlaneGeometry(1, 1);
    smokeGeometry.setAttribute(
        'smokeOpacity',
        new InstancedBufferAttribute(
            new Float32Array(capacity * 3),
            1,
        ).setUsage(DynamicDrawUsage),
    );
    const smokeMaterial = native
        ? new MeshBasicNodeMaterial({
              transparent: true,
              depthWrite: false,
              depthTest: true,
              toneMapped: false,
              fog: false,
          })
        : new ShaderMaterial({
              transparent: true,
              depthWrite: false,
              depthTest: true,
              vertexShader: `
            attribute float smokeOpacity;
            varying float vOpacity;
            varying vec2 vUv;
            void main() {
                vUv = uv * 2.0 - 1.0;
                vOpacity = smokeOpacity;
                gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            }
        `,
              fragmentShader: `
            varying float vOpacity;
            varying vec2 vUv;
            void main() {
                float alpha = (1.0 - smoothstep(0.1, 1.0, length(vUv))) * vOpacity;
                if (alpha < 0.002) discard;
                gl_FragColor = vec4(${smokeColor.map((channel) => channel.toFixed(4)).join(', ')}, alpha);
                #include <colorspace_fragment>
            }
        `,
          });
    if (smokeMaterial instanceof MeshBasicNodeMaterial) {
        const distance = uv().mul(2).sub(1).length();
        const opacity = distance
            .smoothstep(0.1, 1)
            .oneMinus()
            .mul(varying(attribute('smokeOpacity', 'float')));
        smokeMaterial.colorNode = vec4(vec3(...smokeColor), opacity);
        smokeMaterial.alphaTest = 0.002;
    }
    const smoke = new InstancedMesh(smokeGeometry, smokeMaterial, capacity * 3);
    smoke.name = 'WarmProps:Smoke';
    for (const mesh of [fire, smoke]) {
        mesh.count = 0;
        mesh.frustumCulled = false; // Individual source culling happens before filling the bounded pool.
        mesh.raycast = () => {};
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    }
    return {
        fire,
        smoke,
        dispose() {
            for (const mesh of [fire, smoke]) {
                mesh.geometry.dispose();
                mesh.material.dispose();
                mesh.dispose();
            }
        },
    };
}
