import {
    BackSide,
    BufferAttribute,
    Color,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    SphereGeometry,
} from 'three';

/** Inside the sky (800) and outside the garden. */
const radius = 700;
/** After the sky, before the stars and the moon. */
const renderOrder = -2;
const zenith = new Color('#0d0730');
const horizon = new Color('#2b1a6b');
const zenithCover = 0.9;
const horizonCover = 0.68;

/**
 * Deepens the violet night behind the fireworks. The garden's night is light
 * enough for playing, and bursts would wash out on it. Only the sky behind
 * the garden changes; its blocks keep the light they have.
 */
export function createNewYearNightVeil() {
    const geometry = new SphereGeometry(radius, 32, 24);
    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 4);
    const color = new Color();
    for (let index = 0; index < position.count; index += 1) {
        const height = MathUtils.smoothstep(
            position.getY(index) / radius,
            -0.05,
            0.5,
        );
        color
            .copy(horizon)
            .lerp(zenith, height)
            .toArray(colors, index * 4);
        colors[index * 4 + 3] = MathUtils.lerp(
            horizonCover,
            zenithCover,
            height,
        );
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 4));
    const material = new MeshBasicMaterial({
        depthWrite: false,
        fog: false,
        opacity: 0,
        side: BackSide,
        toneMapped: false,
        transparent: true,
        vertexColors: true,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = 'NewYear:NightVeil';
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    return {
        mesh,
        setAmount(amount: number) {
            material.opacity = amount;
            mesh.visible = amount > 0;
        },
        dispose() {
            mesh.removeFromParent();
            geometry.dispose();
            material.dispose();
        },
    };
}
