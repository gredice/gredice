import {
    AdditiveBlending,
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    InstancedMesh,
    Matrix4,
    MeshBasicMaterial,
    MeshStandardMaterial,
    SphereGeometry,
    Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelLodLevel } from '../scene/modelLod/modelLod';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';

type Placement = { x: number; y: number; z: number; color?: string };

// Keep every ornament. Only the roundness changes at smaller screen sizes.
export function createAdventDecorationBatch(
    kind: 'ball' | 'bulb',
    positions: readonly Placement[],
    radius: number,
) {
    if (!positions.length) return null;
    const balls = kind === 'ball';
    const shapes = balls
        ? [
              new SphereGeometry(radius, 14, 10),
              new SphereGeometry(radius, 10, 7),
              new SphereGeometry(radius, 7, 5),
          ]
        : [
              new SphereGeometry(radius, 8, 6),
              new SphereGeometry(radius, 6, 4),
              new SphereGeometry(radius, 5, 3),
          ];
    const material = new MeshStandardMaterial(
        balls
            ? { roughness: seasonalRoles.holidayRed.roughness }
            : {
                  color: seasonalRoles.lampWarm.albedo,
                  emissive: seasonalEmissive.lampWarm,
                  emissiveIntensity: bulbGlow.day,
                  roughness: seasonalRoles.lampWarm.roughness,
              },
    );
    const mesh = new InstancedMesh(shapes[0], material, positions.length);
    mesh.name = balls ? 'PineAdvent_Balls' : 'PineAdvent_Lights';
    mesh.castShadow = balls;
    const matrix = new Matrix4();
    const color = new Color();
    for (const [index, position] of positions.entries()) {
        mesh.setMatrixAt(
            index,
            matrix.setPosition(position.x, position.y, position.z),
        );
        if (position.color) mesh.setColorAt(index, color.set(position.color));
    }

    return {
        mesh,
        material,
        setLevel(level: ModelLodLevel) {
            mesh.geometry = shapes[level];
        },
        // The idle sway draws the mesh with its own copy of the material.
        setGlow(intensity: number) {
            material.emissiveIntensity = intensity;
            mesh.material.emissiveIntensity = intensity;
        },
        dispose() {
            mesh.dispose();
            material.dispose();
            for (const shape of shapes) shape.dispose();
        },
    };
}

/** A bulb's own glow: enough by day to stay warm yellow, more at night. */
export const bulbGlow = { day: 1.2, night: 1.6 } as const;

/** The halo's two shells, as multiples of the bulb's radius. */
const haloShells = [
    { size: 1.6, strength: 0.55 },
    { size: 2.6, strength: 0.25 },
] as const;

/**
 * A soft glow round every bulb: two see-through shells that add their
 * light, one draw for the whole string. A ball looks the same from every
 * side, so the glow needs no turning toward the camera. The lantern's
 * orange keeps the glow warm on green foliage, where the lamp's own yellow
 * turned lime.
 */
export function createAdventHaloBatch(
    positions: readonly Placement[],
    bulbRadius: number,
) {
    if (!positions.length) return null;
    const shells = haloShells.map(({ size, strength }) => {
        const shell = new SphereGeometry(bulbRadius * size, 8, 5);
        const colors = new Float32Array(shell.attributes.position.count * 3);
        colors.fill(strength);
        shell.setAttribute('color', new Float32BufferAttribute(colors, 3));
        return shell;
    });
    const geometry = mergeGeometries(shells);
    for (const shell of shells) shell.dispose();
    const material = new MeshBasicMaterial({
        blending: AdditiveBlending,
        color: seasonalEmissive.lanternGlow,
        depthWrite: false,
        fog: false,
        transparent: true,
        vertexColors: true,
    });
    const mesh = new InstancedMesh(geometry, material, positions.length);
    mesh.name = 'PineAdvent_LightHalos';
    mesh.renderOrder = 2;
    const matrix = new Matrix4();
    for (const [index, position] of positions.entries()) {
        mesh.setMatrixAt(
            index,
            matrix.setPosition(position.x, position.y, position.z),
        );
    }
    return {
        mesh,
        material,
        // The idle sway draws the mesh with its own copy of the material.
        setStrength(strength: number) {
            material.opacity = strength;
            mesh.material.opacity = strength;
        },
        dispose() {
            mesh.dispose();
            material.dispose();
            geometry.dispose();
        },
    };
}

const wireRadius = 0.0055;
const wireSides = 4;
const capSides = 6;

/**
 * The gold trim, one mesh: the wire of the light string through each
 * tier's points and the cap on top of every bauble.
 */
export function createAdventTrimGeometry(
    strings: readonly { points: readonly Placement[]; closed: boolean }[],
    ornaments: readonly Placement[],
    ornamentRadius: number,
) {
    if (!strings.length && !ornaments.length) return null;
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const point = new Vector3();
    const along = new Vector3();
    const out = new Vector3();
    const side = new Vector3();
    const normal = new Vector3();

    for (const { points, closed } of strings) {
        const first = positions.length / 3;
        const count = points.length;
        for (let i = 0; i < count; i++) {
            const before =
                points[closed ? (i + count - 1) % count : Math.max(0, i - 1)];
            const after =
                points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
            along
                .set(after.x - before.x, after.y - before.y, after.z - before.z)
                .normalize();
            point.set(points[i].x, points[i].y, points[i].z);
            out.set(point.x, 0, point.z).normalize();
            side.crossVectors(along, out).normalize();
            out.crossVectors(side, along).normalize();
            for (let j = 0; j < wireSides; j++) {
                const turn = (j / wireSides) * Math.PI * 2;
                normal
                    .copy(out)
                    .multiplyScalar(Math.cos(turn))
                    .addScaledVector(side, Math.sin(turn));
                positions.push(
                    point.x + normal.x * wireRadius,
                    point.y + normal.y * wireRadius,
                    point.z + normal.z * wireRadius,
                );
                normals.push(normal.x, normal.y, normal.z);
            }
        }
        for (let i = 0; i < (closed ? count : count - 1); i++) {
            const a = first + i * wireSides;
            const b = first + ((i + 1) % count) * wireSides;
            for (let j = 0; j < wireSides; j++) {
                const k = (j + 1) % wireSides;
                indices.push(a + j, a + k, b + j, b + j, a + k, b + k);
            }
        }
    }

    const capRadius = ornamentRadius * 0.34;
    for (const ornament of ornaments) {
        const first = positions.length / 3;
        const foot = ornament.y + ornamentRadius * 0.86;
        const head = ornament.y + ornamentRadius * 1.24;
        for (let j = 0; j < capSides; j++) {
            const turn = (j / capSides) * Math.PI * 2;
            const x = Math.cos(turn);
            const z = Math.sin(turn);
            for (const y of [foot, head]) {
                positions.push(
                    ornament.x + x * capRadius,
                    y,
                    ornament.z + z * capRadius,
                );
                normals.push(x, y === head ? 0.5 : 0, z);
            }
        }
        const top = positions.length / 3;
        positions.push(ornament.x, head + capRadius * 0.25, ornament.z);
        normals.push(0, 1, 0);
        for (let j = 0; j < capSides; j++) {
            const a = first + j * 2;
            const b = first + ((j + 1) % capSides) * 2;
            indices.push(a, a + 1, b, b, a + 1, b + 1, a + 1, top, b + 1);
        }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    geometry.normalizeNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
