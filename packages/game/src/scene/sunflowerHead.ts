import {
    BufferGeometry,
    Color,
    DataTexture,
    DoubleSide,
    Float32BufferAttribute,
    LinearFilter,
    LinearMipmapLinearFilter,
    MeshStandardMaterial,
    SRGBColorSpace,
    Vector3,
} from 'three';
import { registerProceduralModelLod } from './modelLod/modelLod';

const turn = Math.PI * 2;
const diskRadius = 0.211;

// Only the disk samples the painted area. The petals and green backing
// sample one white corner so the entire moving head fits in one draw.
function seedTexture() {
    const size = 128;
    const radius = size * 0.42;
    const pixels = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const r =
                Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / radius;
            if (r > 1.08) continue;
            const warmth =
                0.76 + 0.36 * r + 0.26 * Math.exp(-((r - 0.91) ** 2) * 240);
            pixels.set(
                [95 * warmth, 51 * warmth, 24 * warmth, 255],
                4 * (y * size + x),
            );
        }
    }
    // Sunflower florets spiral out from the centre at the golden angle.
    // Paint a shaded socket and a warm raised dot into the same mip chain.
    const count = 105;
    for (let i = 0; i < count; i++) {
        const a = i * Math.PI * (3 - Math.sqrt(5));
        const r = Math.sqrt(i / count) * radius * 0.91;
        const cx = size / 2 + r * Math.cos(a),
            cy = size / 2 + r * Math.sin(a);
        const seed = 3.6 + 0.48 * Math.sin(i * 7);
        for (let y = Math.floor(cy - seed); y < cy + seed; y++) {
            for (let x = Math.floor(cx - seed); x < cx + seed; x++) {
                const dx = (x + 0.5 - cx) / seed,
                    dy = (y + 0.5 - cy) / seed;
                if (dx * dx + dy * dy > 1) continue;
                const lit = Math.max(
                    0,
                    1 - (dx + 0.13) ** 2 - (dy - 0.19) ** 2,
                );
                const light = lit * (0.78 + 0.22 * Math.cos(i * 3));
                pixels.set(
                    [51 + 95 * light, 25 + 61 * light, 14 + 21 * light, 255],
                    4 * (y * size + x),
                );
            }
        }
    }
    const texture = new DataTexture(pixels, size, size);
    texture.name = 'Sunflower:seed spiral';
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

// Each outline runs from a buried root to a gently pointed tip and back.
// The raised centre and both widest shoulders survive even the last tier.
const outline = [
    [0, 0],
    [0.2, -0.65],
    [0.48, -1],
    [0.72, -0.84],
    [0.88, -0.49],
    [1, 0],
    [0.88, 0.44],
    [0.72, 0.8],
    [0.48, 1],
    [0.2, 0.63],
] as const;
const rims = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [0, 2, 3, 5, 7, 8],
    [0, 2, 5, 8],
];

function createSunflowerHeadGeometry() {
    const positions: number[] = [],
        normals: number[] = [],
        colors: number[] = [],
        uvs: number[] = [];
    const tiers: number[][] = [[], [], []];
    const normal = new Vector3();
    const color = new Color();
    function point(x: number, y: number, z: number, u = 0.02, v = 0.02) {
        positions.push(x, y, z);
        normal.normalize().toArray(normals, normals.length);
        color.toArray(colors, colors.length);
        uvs.push(u, v);
    }

    // Stagger the amber back row by half a petal. Offset the shoulders in
    // depth so neighbours overlap like shingles without coincident faces.
    for (const row of [0, 1, 2]) {
        const green = row === 2;
        const count = green ? 9 : 15;
        for (let i = 0; i < count; i++) {
            const start = positions.length / 3;
            const angle =
                (turn * (i + 0.5 * row)) / count +
                0.017 * Math.sin(5 * i + row);
            const c = Math.cos(angle),
                s = Math.sin(angle);
            const length =
                (green ? 0.31 : row ? 0.458 : 0.49) +
                0.016 * Math.sin(i * 7 + row);
            const width =
                (green ? 0.096 : 0.083) * (1 + 0.07 * Math.sin(i * 4));
            const wave = 0.022 * Math.cos(i * 3.1 + row);
            function petalPoint(t: number, side: number, ridge = false) {
                const radius = (green ? 0.01 : 0.124) * (1 - t) + length * t;
                const across = width * side + wave * t * t;
                const depth = green
                    ? -0.046 + 0.064 * t * t - (ridge ? 0.024 : 0)
                    : (row ? 0.038 : 0.085) +
                      0.046 * Math.sin(t * Math.PI) +
                      wave * t +
                      (ridge ? 0.024 : 0) +
                      0.016 * side;
                const slope = (green ? -0.5 : 0.39) * (t * 2 - 1);
                const fold = side * 0.57 - 0.18;
                normal.set(
                    c * slope - s * fold,
                    s * slope + c * fold + (green ? -0.32 : 0.57),
                    1,
                );
                const light =
                    (0.59 + 0.53 * t + (ridge ? 0.32 : 0) - 0.11 * side) *
                    (1 + 0.055 * Math.cos(i * 2.7));
                if (green) color.setRGB(0.038, 0.167, 0.024);
                else
                    color.setRGB(
                        row ? 0.37 : 0.44,
                        (row ? 0.132 : 0.18) + 0.136 * t,
                        0.002 + 0.008 * t,
                    );
                color.multiplyScalar(light);
                point(c * radius - s * across, s * radius + c * across, depth);
            }
            for (const [t, side] of outline) petalPoint(t, side);
            petalPoint(0.48, 0, true);
            tiers.forEach((indices, tier) => {
                const rim = rims[green ? Math.min(tier + 1, 2) : tier];
                for (let j = 0; j < rim.length; j++)
                    indices.push(
                        start + 10,
                        start + rim[j],
                        start + rim[(j + 1) % rim.length],
                    );
            });
        }
    }

    // A convex seed disk and a green cup join the petals to the stem.
    // Decrease radial segments and rings, keeping identical UVs and rim.
    const segments = 30;
    const hub = positions.length / 3;
    normal.set(0, 0.44, 1);
    color.setScalar(1);
    point(0, 0, 0.201, 0.5, 0.5);
    for (const [radius, z, slope] of [
        [0.59, 0.193, 0.16],
        [0.92, 0.165, 0.64],
        [1, 0.127, 1.8],
        [1, 0.127, 0],
        [0.94, 0.025, 0],
        [0.58, -0.041, 0],
    ]) {
        for (let i = 0; i < segments; i++) {
            const angle = (turn * i) / segments,
                x = Math.cos(angle),
                y = Math.sin(angle);
            const side = slope === 0;
            if (side) {
                normal.set(x, y, z > 0.1 ? 0 : -0.68);
                if (z > 0.1) color.setRGB(0.088, 0.032, 0.01);
                else color.setRGB(0.029, 0.14, 0.019);
            } else {
                normal.set(x * slope, y * slope + 0.44, 1);
                color.setScalar(1);
            }
            const uv = side ? 0 : radius * 0.42;
            const centre = side ? 0.02 : 0.5;
            point(
                x * radius * diskRadius,
                y * radius * diskRadius,
                z,
                centre + uv * x,
                centre + uv * y,
            );
        }
    }
    const back = positions.length / 3;
    normal.set(0, 0, -1);
    point(0, 0, -0.067);
    // Duplicate the rim to keep the disk UVs out of the side wall.
    const rings = [
        [0, 1, 2, 4, 5],
        [1, 2, 4],
        [2, 4],
    ];
    tiers.forEach((indices, tier) => {
        const step = tier + 1;
        const ring = rings[tier];
        for (let i = 0; i < segments; i += step) {
            const next = (i + step) % segments;
            let inner = hub;
            for (const level of ring) {
                if (level === 4) inner = hub + 1 + 3 * segments;
                const outer = hub + 1 + level * segments;
                if (inner === hub) indices.push(hub, outer + i, outer + next);
                else
                    indices.push(
                        inner + i,
                        outer + i,
                        outer + next,
                        inner + i,
                        outer + next,
                        inner + next,
                    );
                inner = outer;
            }
            indices.push(back, inner + next, inner + i);
        }
    });
    const geometry = new BufferGeometry();
    geometry.name = 'Sunflower:head';
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setIndex(tiers[0]);
    const medium = new Uint16Array(tiers[1]);
    const far = new Uint16Array(tiers[2]);
    registerProceduralModelLod(geometry, 0.5, () => [
        { index: medium, counts: [] },
        { index: far, counts: [] },
    ]);
    return geometry;
}

const heads = new WeakMap<
    BufferGeometry,
    { geometry: BufferGeometry; material: MeshStandardMaterial }
>();

export function getSunflowerHead(source: BufferGeometry) {
    const cached = heads.get(source);
    if (cached) return cached;
    const map = seedTexture();
    const geometry = createSunflowerHeadGeometry();
    const material = new MeshStandardMaterial({
        name: 'Sunflower:gold',
        vertexColors: true,
        side: DoubleSide,
        roughness: 0.45,
        map,
    });
    const head = { geometry, material };
    heads.set(source, head);
    function dispose() {
        source.removeEventListener('dispose', dispose);
        heads.delete(source);
        geometry.dispose();
        material.dispose();
        map.dispose();
    }
    source.addEventListener('dispose', dispose);
    return head;
}
