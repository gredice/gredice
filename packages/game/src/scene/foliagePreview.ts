import { autumnShrub } from '@gredice/js/autumnShrub';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import {
    Box3,
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    MathUtils,
    Vector3,
} from 'three';
import { treeEntityScale } from '../entities/treeEntityScale';
import type { GameFeatureFlags } from '../GameFlagsContext';
import { SeededRNG } from '../generators/plant/lib/rng';
import type { LeafyStage } from './autumnCanopy';
import { growPineBoughs, growRoundCrown } from './foliageClusters';
import {
    broadLeafPoints,
    type LeafKind,
    leafRimSize,
    mapleLeafPoints,
    registerFoliageLod,
} from './foliageLod';
import { inheritModelLodRadius } from './modelLod/modelLod';
import { addSpringBlossoms } from './springBlossom';

export type FoliageStyle = NonNullable<GameFeatureFlags['foliagePreview']>;
export type Crown = 'tree' | 'bush' | 'maple' | 'shrub' | 'pine';

const scales = {
    tree: new Vector3(...treeEntityScale),
    bush: new Vector3(0.5, 0.5, 0.5),
    maple: new Vector3(1, 1, 1),
    shrub: new Vector3(1, 1, 1),
    pine: new Vector3(0.09, 1, 0.09),
};

// Keep a single-tile crown inside its placement box. One uniform scale
// preserves the folded blades, flower cups and normals. Scale around the
// trunk axis at crown height, then clear the ground and the top of the box.
function fitCrown(
    source: BufferGeometry,
    positions: number[],
    crown: 'maple' | 'shrub',
) {
    const { hitboxWidth, hitboxHeight, hitboxDepth } = (
        crown === 'maple' ? seasonalMaple : autumnShrub
    ).attributes;
    const box = new Box3(
        new Vector3(-hitboxWidth / 2, 0, -hitboxDepth / 2),
        new Vector3(hitboxWidth / 2, hitboxHeight, hitboxDepth / 2),
    );
    // The generator can also grow free-standing, wider groups of pads.
    const authored =
        source.boundingBox ??
        new Box3().setFromArray(source.attributes.position.array);
    if (!box.containsBox(authored)) return;
    const bounds = new Box3().setFromArray(positions);
    if (box.containsBox(bounds)) return;
    const { min, max } = bounds;
    // Leave room for the Float32 conversion at the edges of the hitbox.
    box.expandByScalar(-1e-6);
    const factor = Math.min(
        1,
        box.max.x / Math.max(-min.x, max.x),
        box.max.z / Math.max(-min.z, max.z),
        (box.max.y - box.min.y) / (max.y - min.y),
    );
    const lift = MathUtils.clamp(
        ((1 - factor) * (min.y + max.y)) / 2,
        box.min.y - factor * min.y,
        box.max.y - factor * max.y,
    );
    for (let i = 0; i < positions.length; i += 3) {
        positions[i] *= factor;
        positions[i + 1] = positions[i + 1] * factor + lift;
        positions[i + 2] *= factor;
    }
}

// A few distinct bouquets, broad overlapping fans, or a finer leaf canopy.
const styles = {
    sprigs: { density: 17, leaves: 3, length: 0.13, width: 0.32, shade: 0.9 },
    layers: {
        density: 74,
        leaves: 2,
        length: 0.168,
        width: 0.425,
        shade: 0.73,
    },
    lush: { density: 114, leaves: 3, length: 0.126, width: 0.36, shade: 0.62 },
};

// Shade the shoulders under each of Pine.glb's three flared skirts.
function pineLight(y: number) {
    if (y > 0.24) return 0.99;
    const rise = y > -0.19 ? y + 0.19 : y + 0.68;
    return 1.03 - 0.51 * Math.min(1, Math.max(0, rise * 3.2));
}

/**
 * Pine uses separate palette swatches for the foliage and the wood: `u` is
 * a vertex's first texture coordinate.
 */
export function isPineWood(u: number) {
    return u > 0.15;
}

/**
 * Build leaves in garden units, sharing each crown's batch and sway.
 * Clusters replace the foliage. The other previews decorate its triangles.
 */
export function createFoliagePreview(
    source: BufferGeometry,
    crown: Crown,
    style: FoliageStyle | undefined,
    seed: string,
    detail: number,
    stage: LeafyStage = 'full',
    blossom?: BufferGeometry,
    tint?: Color,
) {
    const rng = new SeededRNG(crown + seed);
    const scale = scales[crown];
    const pine = crown === 'pine';
    const maple = crown === 'maple';
    const clustered = style === 'clusters';
    const shape = clustered || !style ? styles.layers : styles[style];
    const position = source.getAttribute('position');
    const normal = source.getAttribute('normal');
    const color = source.getAttribute('color');
    const uv = source.getAttribute('uv');
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const leaves: LeafKind[] = [];
    // The far tier drops reverse fans. Never anchor a flower to one.
    const reverseFans = blossom && clustered ? new Set<number>() : undefined;
    const base = new Color();
    function isWood(i: number) {
        return pine && isPineWood(uv.getX(i));
    }
    function leafColor(i: number) {
        if (color) return base.fromBufferAttribute(color, i);
        return pine && !isWood(i)
            ? base.setRGB(0.445, 0.8, 1.96)
            : base.setRGB(1, 1, 1);
    }
    function copyVertex(i: number) {
        positions.push(position.getX(i), position.getY(i), position.getZ(i));
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        if (uv) uvs.push(uv.getX(i), uv.getY(i));
        const shade =
            !style || isWood(i)
                ? 1
                : shape.shade *
                  rng.nextRange(0.9, 1.08) *
                  (pine ? pineLight(position.getY(i)) : 1);
        leafColor(i).multiplyScalar(shade).toArray(colors, colors.length);
    }

    const out = new Vector3(),
        anchor = new Vector3();
    const along = new Vector3(),
        across = new Vector3(),
        temp = new Vector3();
    const fans = style === 'layers' || clustered;
    const small = crown === 'shrub' || crown === 'bush';

    function addLeaf(
        i: number,
        angle: number,
        length: number,
        tone: number,
        tint = rng.nextRange(0.86, 1.29),
        width = pine ? (fans ? 0.23 : 0.18) : shape.width,
        rise = 0,
        kind: LeafKind = 'fan',
    ) {
        if (clustered) {
            leafColor(i);
            leaves.push(kind);
        }
        // Project down along the surface. Near the apex use a stable tangent.
        along.set(0, -1, 0);
        if (out.y > 0.99) along.set(1, 0, 0);
        along.projectOnPlane(out).normalize().applyAxisAngle(out, angle);
        across.crossVectors(out, along);
        const first = positions.length / 3;
        const rim = clustered ? leafRimSize(kind) : 6;
        if (kind === 'reverseFan') reverseFans?.add(first + rim);
        const broad = rim === 8;
        const blade = broad || kind === 'accent' || kind === 'needle';
        const shoulder = fans ? 0.8 : 0.64;
        function point(t: number, side: number, lift: number, light: number) {
            temp.copy(anchor)
                .addScaledVector(along, t * length)
                .addScaledVector(across, side * width * length)
                .addScaledVector(out, (t === 0 ? lift : lift + rise) * length)
                .divide(scale);
            positions.push(temp.x, temp.y, temp.z);
            // Invert the normal transform for non-uniform GLTF scales.
            temp.copy(out)
                .addScaledVector(across, side * (blade ? 0.48 : 0.32))
                .addScaledVector(along, t * 0.65 - 0.38)
                .multiply(scale)
                .normalize();
            normals.push(temp.x, temp.y, temp.z);
            const value = light * tone;
            colors.push(
                base.r * value * tint * (0.85 + t * (fans ? 0.85 : 0.55)),
                base.g * value,
                (base.b * value) / tint,
            );
            if (uv) uvs.push(uv.getX(i), uv.getY(i));
        }
        // A buried root followed by the rim, then a raised midrib. Give
        // the exposed broad leaves an extra bend on either side.
        point(0, 0, -0.09, 0.48);
        if (broad) {
            (maple ? mapleLeafPoints : broadLeafPoints)(point);
        } else if (blade) {
            point(0.33, -0.85, 0.07, 0.91);
            point(0.65, -0.76, 0.115, 1.07);
            point(1.1, 0, 0.145, 1.3);
            point(0.65, 0.76, 0.115, 0.96);
            point(0.33, 0.85, 0.07, 0.83);
            point(0.46, 0, 0.21, 1.24);
        } else {
            point(0.34, -1, 0.06, 0.88);
            point(0.74, -shoulder, pine ? 0.135 : 0.09, 1.08);
            point(1, 0, pine ? 0.08 : 0.11, 1.22);
            point(0.74, shoulder, pine ? 0.135 : 0.09, 1.04);
            point(0.34, 1, 0.06, 0.82);
            point(0.49, 0, pine ? 0.15 : 0.215, 1.1);
        }
        for (let k = 0; k < rim; k++)
            indices.push(first + rim, first + k, first + ((k + 1) % rim));
    }

    function finish() {
        const leafEnd = {
            vertices: positions.length / 3,
            indices: indices.length,
        };
        if (blossom) {
            addSpringBlossoms(
                { positions, normals, colors, uvs, indices, reverseFans },
                blossom,
                crown,
                scale,
                seed,
                stage,
                tint,
            );
        }
        if (clustered && (crown === 'maple' || crown === 'shrub'))
            fitCrown(source, positions, crown);
        const result = new BufferGeometry();
        result.setAttribute(
            'position',
            new Float32BufferAttribute(positions, 3),
        );
        result.setAttribute('normal', new Float32BufferAttribute(normals, 3));
        result.setAttribute('color', new Float32BufferAttribute(colors, 3));
        if (uv) result.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
        result.setIndex(indices);
        if (clustered)
            registerFoliageLod(result, scale, leaves, 'crown', leafEnd);
        else inheritModelLodRadius(result, source);
        return result;
    }

    if (clustered) {
        const branch = { rng, detail, anchor, out, addLeaf };
        if (!pine) {
            growRoundCrown(
                branch,
                source,
                scale,
                small,
                styles.layers.length,
                stage,
                maple,
            );
            return finish();
        }
        // Pine.glb combines trunk and foliage. Retain just the wood,
        // remapping its indices so no hidden green cone is uploaded.
        const wood = new Map<number, number>();
        let swatch = -1;
        for (let i = 0; i < position.count; i++) {
            if (isWood(i)) {
                wood.set(i, positions.length / 3);
                copyVertex(i);
            } else {
                swatch = i;
            }
        }
        const count = source.index?.count ?? position.count;
        for (let i = 0; i < count; i++) {
            const vertex = wood.get(source.index?.getX(i) ?? i);
            if (vertex !== undefined) indices.push(vertex);
        }
        if (swatch >= 0) growPineBoughs(branch, swatch, seed);
        return finish();
    }

    for (let i = 0; i < position.count; i++) copyVertex(i);
    const count = source.index?.count ?? position.count;
    for (let i = 0; i < count; i++) indices.push(source.index?.getX(i) ?? i);
    if (!style) return finish();
    const a = new Vector3(),
        ab = new Vector3(),
        ac = new Vector3();
    const spacing = pine ? 0.29 : style === 'lush' ? 1.94 : 0.88;
    const size = small ? 0.82 : 1;
    const density =
        ((pine && fans ? 92 : shape.density) * detail) / (size * size);
    let remaining = rng.nextFloat();

    for (let face = 0; face < count; face += 3) {
        const i = indices[face];
        if (isWood(i)) continue;
        a.fromBufferAttribute(position, i).multiply(scale);
        ab.fromBufferAttribute(position, indices[face + 1])
            .multiply(scale)
            .sub(a);
        ac.fromBufferAttribute(position, indices[face + 2])
            .multiply(scale)
            .sub(a);
        out.crossVectors(ab, ac);
        const area = 0.5 * out.length();
        out.normalize();
        if (out.y < (pine ? -0.12 : -0.5)) continue;
        remaining += density * area;
        while (remaining >= 1) {
            remaining--;
            const u = Math.sqrt(rng.nextFloat()),
                v = rng.nextFloat();
            anchor
                .copy(a)
                .addScaledVector(ab, u * (1 - v))
                .addScaledVector(ac, u * v);
            if (small && anchor.y < 0.13) continue;
            // Evergreen sprays hang down the cone, even across a scalloped lip.
            if (pine) {
                if (Math.hypot(anchor.x, anchor.z) < 0.04) continue;
                out.set(anchor.x, 0, anchor.z).normalize();
                out.y = anchor.y > 0.25 ? 0.32 : 0.43;
                out.normalize();
            }
            const angle = pine
                ? rng.nextRange(-0.13, 0.13)
                : rng.nextRange(-1, 1) * (fans ? 0.6 : 2.4);
            const length =
                (pine
                    ? (fans ? 0.21 : 0.175) * Math.min(1, 1.88 - anchor.y)
                    : shape.length) *
                size *
                rng.nextRange(0.8, 1.18);
            const tone = pine
                ? rng.nextRange(0.91, 1.12) * pineLight(anchor.y)
                : rng.nextRange(0.85, 1.27);
            leafColor(i);
            for (let j = 0; j < shape.leaves; j++) {
                const spread = (j - (shape.leaves - 1) / 2) * spacing;
                addLeaf(
                    i,
                    angle + spread,
                    length * rng.nextRange(0.77, 1.12),
                    tone * rng.nextRange(0.86, 1.14),
                );
            }
        }
    }

    return finish();
}
