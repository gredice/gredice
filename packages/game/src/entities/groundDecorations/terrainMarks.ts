import {
    BufferGeometry,
    CanvasTexture,
    Color,
    Float32BufferAttribute,
    MathUtils,
    MeshLambertMaterial,
} from 'three';
import { SeededRNG } from '../../generators/plant/lib/rng';
import {
    rotateQuarter,
    terrainStoneBevel,
    terrainTopY,
} from '../terrainRim/terrainShapes';
import type { DetailTile } from './terrainDetailTiles';

const cell = 128;
// Keep the four sand ripples at their original offsets in the seeded sequence.
const sandOffsets = [0, 45, 91, 136];
const width = cell * sandOffsets.length;
const stamp = 64;
const stampTop = cell * 3;
const height = stampTop + stamp;
const soilWidth = 16;
const soilDepth = 8;
const pixelsPerTile = 30;
const soilLeft = (width - soilWidth * pixelsPerTile) / 2;
const soilTop = (stampTop + cell - soilDepth * pixelsPerTile) / 2;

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
    ctx.rect(0, cell, width, stampTop - cell);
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

// One 64-pixel strip for four snow and four stone masks. The snow's
// shaded folds and four-ray glints use opposite ends of a colour gradient.
function paintSnow(ctx: CanvasRenderingContext2D, variant: number) {
    const x = variant % 2 ? 16 : 43;
    if (variant !== 2) {
        ctx.beginPath();
        ctx.moveTo(variant === 3 ? 17 : 6, 43);
        ctx.bezierCurveTo(22, 43, 26, variant === 3 ? 22 : 30, 55, 37);
        ctx.bezierCurveTo(33, 37, 31, 54, variant === 3 ? 17 : 6, 43);
        ctx.fill();
        if (variant === 1) {
            ctx.beginPath();
            ctx.moveTo(30, 51);
            ctx.quadraticCurveTo(45, 43, 56, 45);
            ctx.quadraticCurveTo(44, 51, 30, 51);
            ctx.fill();
        }
    }
    if (variant < 2) return;
    ctx.translate(x, 15);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(1.7, -1.7);
    ctx.lineTo(8, 0);
    ctx.lineTo(1.7, 1.7);
    ctx.lineTo(0, 9);
    ctx.lineTo(-1.7, 1.7);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-1.7, -1.7);
    ctx.fill();
    if (variant === 2) {
        ctx.beginPath();
        ctx.arc(-11, 6, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

function paintPolishedStone(ctx: CanvasRenderingContext2D, variant: number) {
    // Let the original stone show through a worn corner and a few small
    // pits. The mark stops at the bevel, leaving the joint itself intact.
    ctx.fillRect(0, 0, stamp, stamp);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(15 + variant * 2, 0);
    ctx.quadraticCurveTo(11, 2, 9, 6);
    ctx.quadraticCurveTo(7, 9, 4, 9);
    ctx.quadraticCurveTo(2, 10, 0, 19 - variant * 3);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(13 + variant, 9, 2.8, 1.8, -0.5, 0, Math.PI * 2);
    ctx.moveTo(8.5, 15);
    ctx.ellipse(7, 15, 1.5, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (variant % 2) {
        ctx.beginPath();
        ctx.ellipse(64, 64, 7, 11, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

function paintStamps(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(i * stamp, stampTop);
        ctx.beginPath();
        ctx.rect(0, 0, stamp, stamp);
        ctx.clip();
        if (i < 4) paintSnow(ctx, i);
        else paintPolishedStone(ctx, i - 4);
        ctx.restore();
    }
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
    paintStamps(ctx);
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

const slabTones = ['#9b8a73', '#887865', '#9a886a', '#8e7d6a'];

function markLayout({ x, z, surface }: DetailTile) {
    if (surface === 'snow' || surface === 'polishedStone') {
        const rng = new SeededRNG(`marks:${x}:${z}`);
        const variant = Math.floor(rng.nextFloat() * 4);
        // Leave a two-texel gutter for filtered and mipmapped sampling.
        const gutter = 2;
        return {
            left: (variant + (surface === 'snow' ? 0 : 4)) * stamp + gutter,
            start: stampTop + gutter,
            size: stamp - 2 * gutter,
            turn: Math.floor(rng.nextFloat() * 4),
            color:
                surface === 'snow'
                    ? undefined
                    : slabTones[Math.floor(rng.nextFloat() * slabTones.length)],
        };
    }
    if (surface === 'sand')
        return {
            left:
                ((Math.imul(x, 37) ^ Math.imul(z, 71) ^ ((x * z) >> 1)) & 3) *
                cell,
            start: 0,
            size: cell,
            turn: 0,
            color: '#a48f60',
        };
    if (
        surface !== 'dirt' &&
        surface !== 'dryDirt' &&
        surface !== 'raisedBedSoil'
    )
        return null;
    // Sample the same earth at a finer scale between the bed's narrow rails.
    // Wrap only the origin. Adjacent tiles share the last UV at each seam.
    const scale = surface === 'raisedBedSoil' ? 2 : 1;
    return {
        left:
            soilLeft +
            MathUtils.euclideanModulo((x + soilWidth / 2) * scale, soilWidth) *
                pixelsPerTile,
        start:
            soilTop +
            MathUtils.euclideanModulo((z + soilDepth / 2) * scale, soilDepth) *
                pixelsPerTile,
        size: pixelsPerTile * scale,
        turn: 0,
        color:
            surface === 'dirt'
                ? '#936f48'
                : surface === 'dryDirt'
                  ? '#825a3a'
                  : '#523222',
    };
}

function markCorner(tile: DetailTile, u: number, v: number) {
    const { surface, top } = tile;
    if (surface === 'raisedBedSoil') {
        // Each U is shifted 0.05 toward its open end. Trim the overlap at
        // the centre of the bed and stop at the three inner timber faces.
        return rotateQuarter([u < 0 ? -0.33 : 0.5, v * 0.76], top.rotation);
    }
    const scale =
        surface === 'polishedStone'
            ? 1 - 2 * terrainStoneBevel
            : surface === 'sand' || surface === 'snow'
              ? 0.92
              : 1;
    return rotateQuarter([u * scale, v * scale], top.rotation);
}

export function createMarkGeometry(tiles: DetailTile[]) {
    const positions: number[] = [],
        uv: number[] = [],
        indices: number[] = [],
        colors: number[] = [];
    const color = new Color();
    for (const tile of tiles) {
        const { top, x, z, surface } = tile;
        const layout = markLayout(tile);
        if (!layout) continue;
        const { left, start, size, turn } = layout;
        const first = positions.length / 3;
        if (layout.color) color.set(layout.color);
        // The GLB crease runs from local -X/+Z to +X/-Z on both corners.
        for (const corner of [
            [-0.5, 0.5],
            [0.5, 0.5],
            [0.5, -0.5],
            [-0.5, -0.5],
        ] as const) {
            const [dx, dz] = markCorner(tile, corner[0], corner[1]);
            const [s, t] =
                surface === 'raisedBedSoil'
                    ? [dx, dz]
                    : rotateQuarter(corner, top.rotation + turn);
            if (surface === 'snow') color.set(t < 0 ? '#caddf8' : '#607195');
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
