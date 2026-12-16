import {
    BufferAttribute,
    Color,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedMesh,
    LatheGeometry,
    MeshBasicMaterial,
    PlaneGeometry,
    ShaderMaterial,
    Vector2,
} from 'three';
import { attribute, uv, varying, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { seasonalRoles } from '../scene/seasonalRoles';

// Unlit smoke in a tinted neutral, never plain grey: the ghost lilac role as
// linear RGB, which colorspace_fragment turns back into that on-screen colour.
const smokeColor = new Color(seasonalRoles.ghostLilac.screen).toArray();

// Unlit: a flame gives light and takes none.
const flameFoot = new Color('#ffd84e');
const flameTip = new Color('#ff7a22');

export function createWarmPropMeshes(capacity: number, native = false) {
    // A small rounded flame: a teardrop 0.09 wide and 0.14 tall with its
    // pivot at the base, 48 triangles, yellow at the foot and orange at the
    // tip. The brazier and the chestnut cart share it.
    const fireGeometry = new LatheGeometry(
        [
            new Vector2(0, 0),
            new Vector2(0.034, 0.014),
            new Vector2(0.045, 0.048),
            new Vector2(0.026, 0.1),
            new Vector2(0, 0.14),
        ],
        6,
    );
    const { position } = fireGeometry.attributes;
    const fireColors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        const rise = position.getY(i) / 0.14;
        flameFoot
            .clone()
            .lerp(flameTip, rise * rise)
            .toArray(fireColors, i * 3);
    }
    fireGeometry.setAttribute('color', new BufferAttribute(fireColors, 3));
    const fire = new InstancedMesh(
        fireGeometry,
        new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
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
