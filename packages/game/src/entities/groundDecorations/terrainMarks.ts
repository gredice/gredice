import {
    BufferGeometry,
    CanvasTexture,
    Color,
    Float32BufferAttribute,
    MathUtils,
    MeshLambertMaterial,
} from 'three';
import { SeededRNG } from '../../generators/plant/lib/rng';
import { rotateQuarter, terrainTopY } from '../terrainRim/terrainShapes';
import type { DetailTile } from './terrainDetailTiles';

const cell = 128;
// Keep the four sand ripples at their original offsets in the seeded sequence.
const sandOffsets = [0, 45, 91, 136];
const width = cell * sandOffsets.length;
const height = cell * 3;
const soilWidth = 16;
const soilDepth = 8;
const pixelsPerTile = 30;
const soilLeft = (width - soilWidth * pixelsPerTile) / 2;
const soilTop = (height + cell - soilDepth * pixelsPerTile) / 2;

function paintSand(ctx: CanvasRenderingContext2D) {
    for (const [i, offset] of sandOffsets.entries()) {
        const rng = new SeededRNG('garden surface marks');
        for (let k = 0; k < offset; k++) rng.nextFloat();
        ctx.save();
        ctx.translate((i + 0.5) * cell, cell / 2);
        ctx.rotate(rng.nextRange(-0.15, 0.15));
        for (let j = 0; j < 3; j++) {
            const x = rng.nextRange(-16, 16),
                y = (j - 1) * 21 + rng.nextRange(-10, 10);
            const w = rng.nextRange(16, 43);
            const bend = rng.nextRange(5, 14);
            ctx.beginPath();
            ctx.moveTo(x - w, y);
            ctx.quadraticCurveTo(x, y + bend, x + w, y);
            ctx.quadraticCurveTo(x - w * 0.25, y + bend + 15, x - w, y);
            ctx.fill();
        }
        ctx.restore();
    }
}

// Earth is one continuous field below the sand strip. Repeat clusters
// that reach a boundary into the opposite gutter for filtered sampling.
function paintSoil(ctx: CanvasRenderingContext2D) {
    const rng = new SeededRNG('garden worn earth');
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, cell, width, height - cell);
    ctx.clip();
    ctx.translate(soilLeft, soilTop);
    ctx.scale(pixelsPerTile, pixelsPerTile);
    for (let i = 0; i < 135; i++) {
        const x = rng.nextRange(0, soilWidth);
        const z = rng.nextRange(0, soilDepth);
        const angle = rng.nextRange(-Math.PI, Math.PI);
        const size = rng.nextRange(0.12, 0.41);
        const count = Math.floor(rng.nextRange(2, 6));
        const patch = new Path2D();
        for (let j = 0; j < count; j++) {
            const u = rng.nextRange(-size, size);
            const v = rng.nextRange(-0.2, 0.2);
            const r = j === 0 ? size : rng.nextRange(0.045, 0.13);
            const h = r * rng.nextRange(0.41, 0.96);
            patch.moveTo(u - r, v);
            patch.quadraticCurveTo(u, v + h, u + r, v);
            patch.quadraticCurveTo(u - r * 0.8, v - h, u - r, v);
        }
        // Each patch fits within one tile of its centre, plus the gutter.
        for (const cx of [x, x - soilWidth, x + soilWidth]) {
            if (cx < -2 || cx > soilWidth + 2) continue;
            for (const cz of [z, z - soilDepth, z + soilDepth]) {
                if (cz < -2 || cz > soilDepth + 2) continue;
                ctx.save();
                ctx.translate(cx, cz);
                ctx.rotate(angle);
                ctx.fill(patch);
                ctx.restore();
            }
        }
    }
    ctx.restore();
}

// Paint a tiny cutout atlas once. No procedural fragment noise, per-frame
// texture updates or additional material variants on the base terrain.
export function createMarkMaterial() {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Sample a single opacity channel. Filtering a transparent colour map
    // darkens thin edges when the camera is zoomed out.
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    paintSand(ctx);
    paintSoil(ctx);
    const alphaMap = new CanvasTexture(canvas);
    return new MeshLambertMaterial({
        name: 'Terrain marks',
        alphaMap,
        vertexColors: true,
        alphaTest: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
    });
}

export function createMarkGeometry(tiles: DetailTile[]) {
    const positions: number[] = [],
        uv: number[] = [],
        indices: number[] = [],
        colors: number[] = [];
    const color = new Color();
    for (const tile of tiles) {
        const { top, x, z, surface } = tile;
        const sand = surface === 'sand';
        if (!sand && surface !== 'dirt' && surface !== 'dryDirt') continue;
        const first = positions.length / 3;
        color.set(
            sand ? '#a48f60' : surface === 'dirt' ? '#936f48' : '#825a3a',
        );
        // Wrap the tile origin only. Its far edge must sample the end of
        // the field, even when the next tile starts at the opposite edge.
        const left = sand
            ? ((Math.imul(x, 37) ^ Math.imul(z, 71) ^ ((x * z) >> 1)) & 3) *
              cell
            : soilLeft +
              MathUtils.euclideanModulo(x + soilWidth / 2, soilWidth) *
                  pixelsPerTile;
        const start = sand
            ? 0
            : soilTop +
              MathUtils.euclideanModulo(z + soilDepth / 2, soilDepth) *
                  pixelsPerTile;
        const size = sand ? cell : pixelsPerTile;
        // The GLB crease runs from local -X/+Z to +X/-Z on both corners.
        for (const corner of [
            [-0.5, 0.5],
            [0.5, 0.5],
            [0.5, -0.5],
            [-0.5, -0.5],
        ] as const) {
            const [s, t] = rotateQuarter(corner, top.rotation);
            const dx = sand ? s * 0.92 : s;
            const dz = sand ? t * 0.92 : t;
            positions.push(x + dx, terrainTopY(top, dx, dz) + 0.002, z + dz);
            colors.push(color.r, color.g, color.b);
            uv.push(
                (left + (0.5 + s) * size) / width,
                1 - (start + (0.5 + t) * size) / height,
            );
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    if (!indices.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}
