import {
    AdditiveBlending,
    type BufferGeometry,
    DataTexture,
    DynamicDrawUsage,
    Group,
    InstancedBufferAttribute,
    InstancedMesh,
    LinearFilter,
    Matrix4,
    MeshBasicMaterial,
    PlaneGeometry,
    Quaternion,
    RGBAFormat,
    Vector3,
} from 'three';
import type { GameQualityProfile } from '../../scene/gameQuality';
import {
    createFireworkField,
    type FireworkLight,
    type FireworkQuadTarget,
} from '../fireworks/fireworkField';
import type { FireworkShell } from '../fireworks/fireworkShow';

const textureSize = 64;
/** Over the garden's own glows, like the meteors. */
const renderOrder = 29;
const glowCapacity = 24;
/** The most stars the whole show draws at once at full density, and spare. */
const starCapacity = 12_000;

let starTexture: DataTexture | null = null;

/** A bright core in a soft skirt. Shared, so it is never disposed. */
function getStarTexture() {
    if (starTexture) return starTexture;
    const data = new Uint8Array(textureSize * textureSize * 4);
    const center = (textureSize - 1) / 2;
    for (let y = 0; y < textureSize; y += 1) {
        for (let x = 0; x < textureSize; x += 1) {
            const distance = Math.min(
                1,
                Math.hypot(x - center, y - center) / center,
            );
            const edge = 1 - distance * distance;
            const core = Math.exp(-((distance / 0.3) ** 2));
            const index = (y * textureSize + x) * 4;
            data.fill(255, index, index + 3);
            data[index + 3] = Math.round(
                Math.min(1, core * 0.82 + 0.28 * edge ** 3) * 255,
            );
        }
    }
    const texture = new DataTexture(data, textureSize, textureSize, RGBAFormat);
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    starTexture = texture;
    return texture;
}

/** Share of the stars and trails each quality tier draws. */
export function getFireworkDensity({
    snowParticleMultiplier,
    tier,
}: Pick<GameQualityProfile, 'snowParticleMultiplier' | 'tier'>) {
    switch (tier) {
        case 'high':
            return 1;
        case 'medium':
            return 0.85;
        case 'auto-constrained':
            return 0.62;
        case 'low':
            return 0.45;
        case 'custom':
            return Math.min(1, 0.35 + snowParticleMultiplier * 0.65);
    }
}

function createQuads(
    name: string,
    capacity: number,
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
) {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const colors = new InstancedBufferAttribute(
        new Float32Array(capacity * 3),
        3,
    );
    colors.setUsage(DynamicDrawUsage);
    mesh.instanceColor = colors;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    // Fireworks are never picked, and a pick would walk every instance.
    mesh.raycast = () => {};
    mesh.count = 0;
    mesh.visible = false;
    const { array } = mesh.instanceMatrix;
    const target: FireworkQuadTarget = {
        capacity,
        colors: new Float32Array(colors.array.buffer),
        matrices: new Float32Array(array.buffer),
    };
    return {
        mesh,
        target,
        show(count: number) {
            mesh.count = count;
            mesh.visible = count > 0;
            if (count === 0) return;
            for (const attribute of [mesh.instanceMatrix, colors]) {
                attribute.clearUpdateRanges();
                attribute.addUpdateRange(0, count * attribute.itemSize);
                attribute.needsUpdate = true;
            }
        },
    };
}

/**
 * The two draws of the show. Stand the group on the viewer's eyes and turn
 * it to the arrival heading; the shells are placed around that.
 */
export function createNewYearFireworkMeshes({
    calm,
    density,
    shells,
    spread,
}: {
    calm: boolean;
    density: number;
    shells: readonly FireworkShell[];
    spread: number;
}) {
    let field = createFireworkField({ calm, density, shells, spread });
    const geometry = new PlaneGeometry(1, 1);
    const material = new MeshBasicMaterial({
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
        map: getStarTexture(),
        toneMapped: false,
        transparent: true,
    });
    const stars = createQuads(
        'NewYear:Stars',
        Math.ceil(starCapacity * density),
        geometry,
        material,
    );
    const glows = createQuads(
        'NewYear:Glows',
        glowCapacity,
        geometry,
        material,
    );
    const group = new Group();
    group.name = 'NewYear:Fireworks';
    group.add(glows.mesh, stars.mesh);

    const inverse = new Quaternion();
    const right = new Vector3();
    const up = new Vector3();
    const light: FireworkLight = { b: 0, g: 0, r: 0, strength: 0 };
    let warmed = false;

    return {
        group,
        /** A turned phone shows another part of the sky. */
        setSpread(next: number) {
            field = createFireworkField({
                calm,
                density,
                shells,
                spread: next,
            });
        },
        /** Draws this second of the show for a camera turned this way. */
        update(time: number, view: Quaternion) {
            inverse.copy(group.quaternion).invert().multiply(view);
            right.set(1, 0, 0).applyQuaternion(inverse);
            up.set(0, 1, 0).applyQuaternion(inverse);
            const basis = {
                rightX: right.x,
                rightY: right.y,
                rightZ: right.z,
                upX: up.x,
                upY: up.y,
                upZ: up.z,
            };
            stars.show(field.writeStars(time, basis, stars.target));
            glows.show(field.writeGlows(time, basis, glows.target));
            return field.readLight(time, light);
        },
        /**
         * Draws one quad nobody can see, so the program, the texture and both
         * buffers are on the GPU before the first rocket.
         */
        warm() {
            if (warmed) return;
            warmed = true;
            const hidden = new Matrix4().makeScale(0, 0, 0);
            for (const { mesh, show } of [stars, glows]) {
                mesh.setMatrixAt(0, hidden);
                show(1);
            }
        },
        dispose() {
            group.removeFromParent();
            stars.mesh.dispose();
            glows.mesh.dispose();
            geometry.dispose();
            material.dispose();
        },
    };
}

export type NewYearFireworkMeshes = ReturnType<
    typeof createNewYearFireworkMeshes
>;
