import { type BufferGeometry, Color, Quaternion, Vector3 } from 'three';
import { SeededRNG } from '../generators/plant/lib/rng';
import type { LeafyStage } from './autumnCanopy';
import type { Crown } from './foliagePreview';

const up = new Vector3(0, 1, 0);
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

/**
 * Plant each Blender flower on the exposed surface of the actual leaves.
 * Sampling the finished crown keeps the cups attached on smooth mounds,
 * clustered leaves and the separate pads of the maple alike. They share the
 * crown's draw, shadow and motion, including when a whole grove is batched.
 */
export function addSpringBlossoms(
    {
        positions,
        normals,
        colors,
        uvs,
        indices,
        reverseFans,
    }: {
        positions: number[];
        normals: number[];
        colors: number[];
        uvs: number[];
        indices: number[];
        reverseFans?: Set<number>;
    },
    blossom: BufferGeometry,
    crown: Crown,
    scale: Vector3,
    seed: string,
    stage: LeafyStage,
    tint = new Color(1, 1, 1),
) {
    // The shrub's sparse mounds are fallen leaves on the ground.
    if (crown === 'pine' || (crown === 'shrub' && stage === 'sparse')) return;
    const full = crown === 'shrub' ? 5 : crown === 'bush' ? 9 : 14;
    const count = Math.ceil(
        full * (stage === 'sparse' ? 0.4 : stage === 'thinning' ? 0.7 : 1),
    );
    const rng = new SeededRNG(`blossom:${seed}`);
    const offset = rng.nextFloat() * Math.PI * 2;
    const out = new Vector3();
    const point = new Vector3();
    const anchor = new Vector3();
    const anchors: Vector3[] = [];
    const rotation = new Quaternion();
    const color = new Color();
    const flower = blossom.attributes;
    // Only the indexed surface is visible. The maple overview in particular
    // drops loose leaves but keeps all their vertices in its position buffer.
    // Prefer the middle of a fan or a solid pad over the edge of a blade.
    const faces = new Uint16Array(positions.length / 3);
    for (const index of indices) faces[index]++;
    const supports = [];
    for (let i = 0; i < faces.length; i++) {
        if (faces[i] < 5 || reverseFans?.has(i)) continue;
        point.fromArray(positions, i * 3).multiply(scale);
        // Keep the maple's broadest petals inside its 0.9 tile hitbox.
        if (
            crown === 'maple' &&
            Math.max(Math.abs(point.x), Math.abs(point.z)) > 0.37
        )
            continue;
        supports.push(point.clone());
    }
    if (!supports.length) return;
    for (let k = 0; k < count; k++) {
        // Spread the flowers around the upper hemisphere. The supporting
        // vertex is the furthest one in this direction, in garden units.
        const y = 1 - (k + 0.5) / count;
        const angle = offset + k * goldenAngle;
        const r = Math.sqrt(1 - y * y);
        out.set(r * Math.cos(angle), y, r * Math.sin(angle));
        let best = -Infinity;
        for (const support of supports) {
            const score = support.dot(out);
            if (score > best) {
                best = score;
                anchor.copy(support);
            }
        }
        if (anchors.some((other) => other.distanceToSquared(anchor) < 0.024))
            continue;
        anchors.push(anchor.clone());
        const size = rng.nextRange(0.82, 1.08);
        // Sink the heart into the leaf while leaving the cupped rim above it.
        anchor.addScaledVector(out, -0.017 * size);
        rotation.setFromUnitVectors(up, out);
        const first = positions.length / 3;
        for (let i = 0; i < flower.position.count; i++) {
            point
                .fromBufferAttribute(flower.position, i)
                .multiplyScalar(size)
                .applyQuaternion(rotation)
                .add(anchor)
                .divide(scale);
            positions.push(point.x, point.y, point.z);
            point
                .fromBufferAttribute(flower.normal, i)
                .applyQuaternion(rotation)
                .multiply(scale)
                .normalize();
            normals.push(point.x, point.y, point.z);
            // Undo the bush palette swatch or the shrub's green material.
            color.fromBufferAttribute(flower.color, i);
            colors.push(color.r / tint.r, color.g / tint.g, color.b / tint.b);
            if (uvs.length) uvs.push(uvs[0], uvs[1]);
        }
        const length = blossom.index?.count ?? flower.position.count;
        for (let i = 0; i < length; i++)
            indices.push(first + (blossom.index?.getX(i) ?? i));
    }
}
