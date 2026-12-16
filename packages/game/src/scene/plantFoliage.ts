import {
    Box3,
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Vector3,
} from 'three';
import type { GameAssetName } from '../data/models';
import {
    broadLeafPoints,
    type LeafKind,
    registerFoliageLod,
} from './foliageLod';

export const plantLeafParts: Partial<Record<GameAssetName, string>> = {
    PalmTree: 'PalmTree_Frond',
    Sunflower: 'Sunflower_Leaves',
    Rose: 'Rose_Leaves',
    Tulip: 'Tulip_Leaves',
    GardenFlower: 'GardenFlower_Leaves',
    AutumnAsterPot: 'AutumnAsterPot_Foliage',
    AutumnGrassTuft: 'AutumnGrassTuft_Foliage',
    AutumnSeedHeads: 'AutumnSeedHeads_Foliage',
    WinterHollyPot: 'WinterHollyPot_Model',
    WinterFir: 'WinterFir_Model',
    WinterAdventWreath: 'WinterAdventWreath_Model',
    WinterGate: 'WinterGate_Leaf',
    WinterColdFrame: 'WinterColdFrame_Model',
    WinterSnowdrops: 'WinterSnowdrops_Model',
    WinterWheat: 'WinterWheat_Model',
    LemonadeStand: 'LemonadeStand_plant_leaf_',
};

export const palmTreeScale = 0.355;
export const sunflowerScale = 0.656;

const up = new Vector3(0, 1, 0);
const white = new Color(1, 1, 1);
const radial = (angle: number) =>
    new Vector3(Math.cos(angle), 0, Math.sin(angle));

// Several plants share a mesh with stems, soil or fruit. Follow the
// authored islands, independent of vertex order, so only leaves change.
function islands(source: BufferGeometry) {
    const position = source.attributes.position;
    const index = source.index;
    const parents = Array.from({ length: position.count }, (_, i) => i);
    function root(v: number) {
        while (v !== parents[v]) {
            parents[v] = parents[parents[v]];
            v = parents[v];
        }
        return v;
    }
    const parts = new Map<number, number[]>();
    if (!index) return parts.values();
    for (let i = 0; i < index.count; i += 3) {
        const a = root(index.getX(i));
        parents[root(index.getX(i + 1))] = a;
        parents[root(index.getX(i + 2))] = a;
    }
    for (const v of index.array) {
        const key = root(v);
        const part = parts.get(key);
        if (part) part.push(v);
        else parts.set(key, [v]);
    }
    return parts.values();
}

type Blade = {
    start: Vector3;
    tip: Vector3;
    width: number;
    color: Color;
    arch?: number;
    roll?: number;
};

// Attach the fold to the live stem rather than lifting the entire leaf.
// The broadest section bends out of plane and tapers back to a sharp tip.
function buildLeaves(
    source: BufferGeometry,
    name: string,
    retained: number[],
    blades: Blade[],
    scale: number,
) {
    const positions: number[] = [],
        normals: number[] = [],
        colors: number[] = [],
        indices: number[] = [];
    const mapped = new Map<number, number>();
    const point = new Vector3();
    const base = new Color();
    const { position, normal, color } = source.attributes;
    for (const i of retained) {
        let v = mapped.get(i);
        if (v === undefined) {
            v = mapped.size;
            mapped.set(i, v);
            point.fromBufferAttribute(position, i).toArray(positions, v * 3);
            point.fromBufferAttribute(normal, i).toArray(normals, v * 3);
            (color ? base.fromBufferAttribute(color, i) : white).toArray(
                colors,
                v * 3,
            );
        }
        indices.push(v);
    }

    const leaves: LeafKind[] = [];
    for (const { start, tip, width, color, arch = 0, roll = 0 } of blades) {
        const along = tip.clone().sub(start);
        const length = along.length();
        if (length < 0.0001) continue;
        along.normalize();
        const across = new Vector3().crossVectors(up, along);
        if (across.lengthSq() < 0.0001) across.set(1, 0, 0);
        across.normalize().applyAxisAngle(along, roll);
        const out = new Vector3().crossVectors(along, across);
        const first = positions.length / 3;
        function add(t: number, side: number, lift: number, light: number) {
            const u = t / 1.08;
            point
                .copy(start)
                .addScaledVector(along, u * length)
                .addScaledVector(across, side * width)
                .addScaledVector(
                    out,
                    4 * arch * u * (1 - u) + width * (lift - 0.115 * u) * 1.8,
                );
            positions.push(point.x, point.y, point.z);
            point
                .copy(out)
                .addScaledVector(across, side * 0.52)
                .addScaledVector(
                    along,
                    (2 * u - 1) * (0.31 + (4 * arch) / length),
                )
                .normalize();
            normals.push(point.x, point.y, point.z);
            colors.push(
                color.r * light * (0.85 + t * 0.85),
                color.g * light,
                color.b * light,
            );
        }
        add(0, 0, 0, 0.55);
        broadLeafPoints(add);
        for (let i = 0; i < 8; i++)
            indices.push(first + 8, first + i, first + ((i + 1) % 8));
        leaves.push('blade');
    }
    if (!leaves.length) return source;
    const result = new BufferGeometry();
    result.name = `PlantLeaves:${name}`;
    result.setAttribute('position', new Float32BufferAttribute(positions, 3));
    result.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    result.setAttribute('color', new Float32BufferAttribute(colors, 3));
    result.setIndex(indices);
    registerFoliageLod(
        result,
        new Vector3().setScalar(scale),
        leaves,
        name === 'WinterFir_Model' ? 'crown' : 'default',
    );
    return result;
}

function palm(blades: Blade[], points: Vector3[], detail: number) {
    // All ten fronds have their own lengths, bearings and droop.
    const tip = points.reduce((a, b) =>
        a.x * a.x + a.z * a.z > b.x * b.x + b.z * b.z ? a : b,
    );
    const start = points.reduce((a, b) =>
        a.x * a.x + a.z * a.z < b.x * b.x + b.z * b.z ? a : b,
    );
    const along = tip.clone().sub(start);
    const side = new Vector3().crossVectors(up, along).normalize();
    const width = Math.max(...points.map((p) => Math.abs(p.dot(side))));
    const high = Math.max(...points.map((p) => p.y));
    const arch = high - (start.y + tip.y) * 0.5;
    const at = (t: number) =>
        start
            .clone()
            .lerp(tip, t)
            .addScaledVector(up, 4 * arch * t * (1 - t));
    blades.push({ start, tip, width: width * 0.55, color: white, arch });
    const count = detail === 1 ? 6 : 4;
    for (let j = 0; j < count; j++) {
        const t = j / count;
        for (const sign of [-1, 1]) {
            const u = 0.04 + t * 0.72 + (sign === 1 ? 0.02 : 0);
            const reach =
                width * (0.84 + 0.38 * Math.sin(t * Math.PI) - 0.36 * t);
            blades.push({
                start: at(u),
                tip: at(Math.min(1, u + 0.23))
                    .addScaledVector(side, reach * sign)
                    .addScaledVector(up, -reach * 0.48),
                width: (along.length() * 0.64) / count,
                arch: 0.09,
                roll: sign * 0.21,
                color: white.clone().multiplyScalar(0.85 + (j % 3) * 0.1),
            });
        }
    }
}

// Overlapping rings replace the rounded leaf masses. Keep every stalk,
// flower, berry and ornament on the original mesh and at its authored pivot.
function rosette(
    blades: Blade[],
    box: Box3,
    color: Color,
    fir: boolean,
    detail: number,
) {
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const radius = Math.max(size.x, size.z) * (fir ? 0.5 : 0.565);
    for (let row = 0; row < 3; row++) {
        const count = (detail === 1 ? 13 : 10) - row * 2;
        const reach = radius * (1 - row * (fir ? 0.23 : 0.15));
        for (let j = 0; j < count; j++) {
            const angle =
                ((j + row * 0.47) * Math.PI * 2) / count + centre.y * 3;
            const direction = radial(angle);
            const start = centre
                .clone()
                .setY(fir ? box.max.y : box.min.y + size.y * 0.24);
            const y =
                box.min.y +
                size.y *
                    ((fir ? row * 0.28 : 0.16 + row * 0.345) +
                        0.08 * Math.sin(angle * 5));
            blades.push({
                start,
                tip: centre.clone().setY(y).addScaledVector(direction, reach),
                width: (reach * (fir ? 4.6 : 5.7)) / count,
                arch: reach * (fir ? 0.2 : 0.27),
                roll: 0.22 * Math.sin(angle * 3),
                color: color
                    .clone()
                    .multiplyScalar(0.73 + row * 0.1 + (j % 3) * 0.085),
            });
        }
    }
}

// Endpoints come from the long axis of each small authored leaf. The
// lower end is its attachment, even on an off-centre rose stem.
function endpoints(points: Vector3[]) {
    function opposite(from: Vector3) {
        return points.reduce((a, b) =>
            a.distanceToSquared(from) > b.distanceToSquared(from) ? a : b,
        );
    }
    const a = opposite(points[0]);
    const b = opposite(a);
    return a.y < b.y ? { start: a, tip: b } : { start: b, tip: a };
}

function flower(
    blades: Blade[],
    name: string,
    points: Vector3[],
    color: Color,
) {
    const { start, tip } = endpoints(points);
    const length = start.distanceTo(tip);
    const along = tip.clone().sub(start).normalize();
    const j = blades.length;
    if (name.startsWith('Sunflower_')) {
        // Splay the two rows in depth so they read from above as well
        // as from the front. Retain the two greens and the moving head.
        start.set(0, start.y, 0.02);
        tip.z += length * (j % 2 ? 0.48 : -0.38);
        blades.push({
            start,
            tip,
            width: length * 0.36,
            arch: length * 0.14,
            roll: Math.sign(tip.x) * 0.46,
            color,
        });
    } else if (name === 'Rose_Leaves') {
        tip.addScaledVector(along, length * 0.22);
        const joint = start
            .clone()
            .lerp(tip, 0.13)
            .addScaledVector(up, length * 0.047);
        blades.push({
            start,
            tip,
            width: length * 0.39,
            arch: length * 0.15,
            color,
        });
        for (const sign of [-1, 1]) {
            const direction = along.clone().applyAxisAngle(up, sign * 0.91);
            blades.push({
                start: joint,
                tip: joint.clone().addScaledVector(direction, length * 0.77),
                width: length * 0.255,
                arch: length * 0.1,
                roll: sign * 0.31,
                color: color.clone().multiplyScalar(0.86),
            });
        }
    } else if (name === 'Tulip_Leaves') {
        const direction = new Vector3(tip.x, 0, tip.z).normalize();
        blades.push({
            start: new Vector3(0, 0.006, 0),
            tip: direction.multiplyScalar(0.139).setY(tip.y * 1.23),
            width: 0.052,
            arch: 0.03,
            roll: 0.18,
            color,
        });
    } else {
        blades.push({
            start,
            tip,
            width: length * 0.38,
            arch: length * 0.12,
            color,
        });
    }
}

export function createPlantFoliage(
    source: BufferGeometry,
    name: string,
    detail: number,
) {
    const { position, normal, color } = source.attributes;
    if (!source.index || !position || !normal) return source;
    const retained: number[] = [];
    const blades: Blade[] = [];
    const frond = name.startsWith('PalmTree_Frond');
    for (const part of islands(source)) {
        const points = Array.from(new Set(part), (i) =>
            new Vector3().fromBufferAttribute(position, i),
        );
        const box = new Box3().setFromPoints(points);
        const size = box.getSize(new Vector3());
        const tint = color
            ? new Color().fromBufferAttribute(color, part[0])
            : white;
        if (frond) palm(blades, points, detail);
        else if (name === 'AutumnAsterPot_Foliage' && size.x > 0.4)
            rosette(blades, box, tint, false, detail);
        else if (name === 'WinterFir_Model' && tint.g > tint.r)
            rosette(blades, box, tint, true, detail);
        else if (
            (name === 'WinterAdventWreath_Model' ||
                name === 'WinterGate_Leaf') &&
            tint.g > tint.r &&
            tint.g > tint.b &&
            // Only the sprigs. The continuous ring has the same evergreen tint.
            Math.max(size.x, size.y, size.z) < 0.25
        ) {
            const { start, tip } = endpoints(points);
            const length = start.distanceTo(tip);
            blades.push({
                start,
                tip,
                width: length * 0.34,
                arch: length * 0.14,
                roll: name === 'WinterGate_Leaf' ? Math.PI / 2 : 0,
                color: tint,
            });
        } else if (
            name === 'WinterColdFrame_Model' &&
            tint.g > tint.r &&
            tint.g > tint.b &&
            // Seedling leaves start above the soil and share the stem tint.
            box.min.y > 0.26
        ) {
            flower(blades, name, points, tint);
        } else if (
            name === 'WinterHollyPot_Model' &&
            tint.g > tint.r &&
            size.x > 0.5
        )
            rosette(blades, box, tint, false, detail);
        else if (
            (name === 'WinterHollyPot_Model' && tint.g > tint.r) ||
            name.includes('_Leaves') ||
            name.startsWith('LemonadeStand_plant_leaf_')
        ) {
            flower(blades, name, points, tint);
        } else if (
            name === 'WinterSnowdrops_Model' &&
            // The hooked stems share the leaf tint and start at the same
            // height. Only the six basal leaves stop below the bells.
            box.min.y < 0.07 &&
            box.max.y < 0.28 &&
            size.y > 0.18
        ) {
            // Leaves grow in pairs at the foot of the arching stalk.
            // Twist them apart so they don't disappear behind the bells.
            const { start, tip } = endpoints(points);
            const side = Math.sign(tip.x - start.x);
            tip.x += side * 0.04;
            tip.z += 0.028;
            blades.push({
                start,
                tip,
                width: 0.069,
                arch: 0.02,
                roll: side * 0.91,
                color: tint,
            });
            blades.push({
                start,
                tip: start.clone().add(new Vector3(side * 0.062, 0.12, -0.09)),
                width: 0.055,
                arch: 0.032,
                color: tint,
            });
        } else if (
            // The three rows of blades start above the dish. Keep the
            // bound sheaf below them and the apple and stalk at the top.
            (name === 'WinterWheat_Model' &&
                box.min.y > 0.16 &&
                size.y > 0.18 &&
                tint.g > tint.r) ||
            ((name === 'AutumnGrassTuft_Foliage' ||
                name === 'AutumnSeedHeads_Foliage') &&
                box.min.y < 0.05 &&
                size.y < 0.35)
        ) {
            const { start, tip } = endpoints(points);
            const width = name.startsWith('Autumn') ? 0.046 : 0.068;
            blades.push({
                start,
                tip,
                width,
                color: tint,
                arch: width * 0.35,
                roll: blades.length % 2 ? 0.52 : -0.52,
            });
        } else retained.push(...part);
    }
    return buildLeaves(
        source,
        name,
        retained,
        blades,
        frond
            ? palmTreeScale
            : name.startsWith('Sunflower_')
              ? sunflowerScale
              : 1,
    );
}
