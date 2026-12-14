import {
    BufferGeometry,
    CanvasTexture,
    Color,
    Float32BufferAttribute,
    MeshLambertMaterial,
} from 'three';
import { SeededRNG } from '../../generators/plant/lib/rng';
import { dryGroundDarkColor } from '../dryGroundPalette';
import { rotateQuarter, terrainTopY } from '../terrainRim/terrainShapes';
import type { DetailTile } from './terrainDetailTiles';

const cell = 128;
const variants = 4;
const rows = ['sand', 'dirt', 'dryDirt'];

// Paint a tiny cutout atlas once. No procedural fragment noise, per-frame
// texture updates or additional material variants on the base terrain.
export function createMarkMaterial() {
    const canvas = document.createElement('canvas');
    canvas.width = cell * variants;
    canvas.height = cell * rows.length;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Sample a single opacity channel. Filtering a transparent colour map
    // darkens thin edges when the camera is zoomed out.
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    const rng = new SeededRNG('garden surface marks');
    for (let i = 0; i < variants; i++) {
        for (const [row, surface] of rows.entries()) {
            ctx.save();
            ctx.translate(i * cell + 64, row * cell + 64);
            ctx.rotate(rng.nextRange(-0.15, 0.15));
            if (surface === 'dryDirt') {
                // A broken central plate with tapered, branching cracks.
                ctx.translate(rng.nextRange(-10, 10), rng.nextRange(-10, 10));
                ctx.rotate(i * 1.6);
                ctx.beginPath();
                const corners = Array.from({ length: 6 }, (_, j) => {
                    const angle = (j * Math.PI) / 3;
                    const x = Math.cos(angle) * rng.nextRange(11, 21),
                        z = Math.sin(angle) * rng.nextRange(11, 21);
                    ctx.lineTo(x, z);
                    return { x, z, angle };
                });
                ctx.closePath();
                for (const { x, z, angle } of corners) {
                    if (rng.nextFloat() < 0.25) continue;
                    ctx.moveTo(x, z);
                    ctx.lineTo(Math.cos(angle) * 31, Math.sin(angle) * 32);
                    ctx.lineTo(
                        Math.cos(angle + 0.29) * 42,
                        Math.sin(angle + 0.29) * 42,
                    );
                    if (rng.nextFloat() < 0.6) {
                        ctx.moveTo(Math.cos(angle) * 31, Math.sin(angle) * 32);
                        ctx.lineTo(
                            Math.cos(angle - 0.31) * 40,
                            Math.sin(angle - 0.31) * 40,
                        );
                    }
                }
                ctx.lineWidth = 2.3;
                ctx.stroke();
            } else {
                const sand = surface === 'sand';
                for (let j = 0; j < (sand ? 3 : 2); j++) {
                    const x = rng.nextRange(-16, 16),
                        y = (j - 1) * 21 + rng.nextRange(-10, 10);
                    const w = rng.nextRange(16, 43);
                    const bend = sand ? rng.nextRange(5, 14) : 2;
                    ctx.beginPath();
                    ctx.moveTo(x - w, y);
                    ctx.quadraticCurveTo(x, y + bend, x + w, y);
                    ctx.quadraticCurveTo(
                        x - w * 0.25,
                        y + bend + (sand ? 15 : 9),
                        x - w,
                        y,
                    );
                    ctx.fill();
                }
            }
            ctx.restore();
        }
    }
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
        const row = rows.indexOf(tile.surface);
        if (row < 0) continue;
        const { top, x, z } = tile;
        const variant =
            (Math.imul(x, 37) ^ Math.imul(z, 71) ^ ((x * z) >> 1)) & 3;
        const first = positions.length / 3;
        color.set(
            tile.surface === 'sand'
                ? '#a48f60'
                : tile.surface === 'dirt'
                  ? '#996937'
                  : dryGroundDarkColor,
        );
        // The GLB crease runs from local -X/+Z to +X/-Z on both corners.
        for (const [u, v] of [
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
        ]) {
            const [dx, dz] = rotateQuarter(
                [(u - 0.5) * 0.92, (v - 0.5) * 0.92],
                top.rotation,
            );
            positions.push(x + dx, terrainTopY(top, dx, dz) + 0.002, z + dz);
            const [s, t] = rotateQuarter([u - 0.5, v - 0.5], top.rotation);
            colors.push(color.r, color.g, color.b);
            uv.push(
                (variant + 0.5 + s) / variants,
                1 - (row + 0.5 + t) / rows.length,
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
