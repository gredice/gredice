import {
    type BufferGeometry,
    CircleGeometry,
    Color,
    Matrix3,
    Matrix4,
    Vector3,
} from 'three';
import {
    buildGeneratedPlantRenderData,
    generatePlantTopology,
} from './generatedPlantRenderData';
import { getGeneratedPlantTemplateSeed } from './generatedPlantTemplates';
import type { PlantDefinition } from './plant-definition-types';
import { getPlantLeafGeometry } from './plantLeafGeometry';
import { createPlantStemGeometryShell } from './plantStemGeometry';
import { getPlantVegetableGeometry } from './plantVegetableGeometry';

export interface PlantSpriteBake {
    definition: PlantDefinition;
    generation: number;
    variant: number;
    flowerGrowth: number;
    fruitGrowth: number;
    azimuth: number;
    elevation: number;
    size: number;
}

export interface PlantSpriteBatch {
    tiles: ReturnType<typeof bakePlantSprite>[];
    durationMs: number;
}

const stem = createPlantStemGeometryShell();
const flower = new CircleGeometry(1, 8);
const SUPERSAMPLE = 2;
const GUTTER = 2;

interface Vertex {
    x: number;
    y: number;
    z: number;
    height: number;
    light: number;
}

/** Orthographic depth test in the worker. Clip storage roots against the
 * soil before shading, so a buried carrot never appears above its leaves. */
function drawTriangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    color: Color,
    side: number,
    depth: Float32Array,
    pixels: Uint8ClampedArray,
) {
    const abx = b.x - a.x,
        aby = b.y - a.y,
        acx = c.x - a.x,
        acy = c.y - a.y;
    const det = abx * acy - aby * acx;
    if (Math.abs(det) < 1e-6) return;
    const pad = GUTTER * SUPERSAMPLE;
    const minX = Math.max(pad, Math.ceil(Math.min(a.x, b.x, c.x)));
    const minY = Math.max(pad, Math.ceil(Math.min(a.y, b.y, c.y)));
    const maxX = Math.min(side - pad - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const maxY = Math.min(side - pad - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const v = ((x - a.x) * acy - (y - a.y) * acx) / det;
            const w = ((y - a.y) * abx - (x - a.x) * aby) / det;
            const u = 1 - v - w;
            if (
                u < 0 ||
                v < 0 ||
                w < 0 ||
                u * a.height + v * b.height + w * c.height < 0
            )
                continue;
            const pixel = y * side + x;
            const z = u * a.z + v * b.z + w * c.z;
            if (z <= depth[pixel]) continue;
            depth[pixel] = z;
            const light = 255 * (u * a.light + v * b.light + w * c.light);
            pixels[pixel * 4] = color.r * light;
            pixels[pixel * 4 + 1] = color.g * light;
            pixels[pixel * 4 + 2] = color.b * light;
            pixels[pixel * 4 + 3] = 255;
        }
    }
}

// Average covered samples only. Keep the unassociated colour even at soft
// edges so filtering it against the soil doesn't add dark rims.
function resolveCoverage(samples: Uint8ClampedArray, size: number) {
    const pixels = new Uint8Array(size * size * 4);
    const offsets = [0, 4, size * 8, size * 8 + 4];
    let left = size,
        bottom = size,
        right = 0,
        top = 0;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const base = (y * size * 2 + x) * 8;
            let r = 0,
                g = 0,
                b = 0,
                count = 0;
            for (const offset of offsets) {
                const i = base + offset;
                if (samples[i + 3] === 0) continue;
                r += samples[i];
                g += samples[i + 1];
                b += samples[i + 2];
                count++;
            }
            if (count === 0) continue;
            const p = (y * size + x) * 4;
            pixels[p] = r / count;
            pixels[p + 1] = g / count;
            pixels[p + 2] = b / count;
            pixels[p + 3] = Math.round((255 * count) / 4);
            left = Math.min(left, x);
            bottom = Math.min(bottom, y);
            right = Math.max(right, x + 1);
            top = y + 1;
        }
    }
    if (left === size) return null;
    // Keep even partially covered texels and the two transparent texels
    // reserved by drawTriangle. Trim the card only, never resample the tile.
    return {
        pixels,
        crop: {
            x: (left - GUTTER) / size,
            y: (bottom - GUTTER) / size,
            width: (right - left + 2 * GUTTER) / size,
            height: (top - bottom + 2 * GUTTER) / size,
        },
    };
}

/**
 * Reuse the game's organ positions, colours and profiles without allocating
 * a renderer or a second graphics context. Rasterized pixels encode the
 * crop's albedo and local surface relief. The live scene supplies lighting.
 */
export function bakePlantSprite(request: PlantSpriteBake) {
    const {
        definition,
        generation,
        variant,
        flowerGrowth,
        fruitGrowth,
        azimuth,
        elevation,
        size,
    } = request;
    const topology = generatePlantTopology({
        generation,
        plantDefinition: definition,
        seed: getGeneratedPlantTemplateSeed({ definition, variant }),
    });
    const data = buildGeneratedPlantRenderData({
        flowerGrowth,
        fruitGrowth,
        plantDefinition: definition,
        topology,
        renderDetailedGeometry: true,
    });
    // The template's quarter turn is shared by all fields with this variant.
    const view = new Matrix4()
        .makeRotationX(elevation)
        .multiply(
            new Matrix4().makeRotationY(-azimuth - (variant * Math.PI) / 2),
        );
    const temp = new Vector3();
    const normal = new Vector3();
    const normalMatrix = new Matrix3();
    const meshes: {
        vertices: Vertex[];
        indices: ArrayLike<number> | undefined;
        color: Color;
    }[] = [];
    let left = Infinity,
        right = -Infinity,
        bottom = Infinity,
        top = -Infinity;
    function project(
        geometry: BufferGeometry,
        matrix: Matrix4,
        color: Color,
        startRadius = 1,
        endRadius = 1,
    ) {
        const pos = geometry.getAttribute('position');
        const normals = geometry.getAttribute('normal');
        normalMatrix.getNormalMatrix(matrix);
        const vertices: Vertex[] = [];
        for (let i = 0; i < pos.count; i++) {
            temp.fromBufferAttribute(pos, i);
            const radius = temp.y === 0 ? startRadius : endRadius;
            temp.x *= radius;
            temp.z *= radius;
            temp.applyMatrix4(matrix);
            const height = temp.y;
            temp.applyMatrix4(view);
            const { x, y, z } = temp;
            if (height >= 0) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                bottom = Math.min(bottom, y);
                top = Math.max(top, y);
            }
            normal
                .fromBufferAttribute(normals, i)
                .applyNormalMatrix(normalMatrix)
                .transformDirection(view);
            const facing = normal.z < 0 ? -1 : 1;
            const light =
                0.82 +
                facing * (0.15 * normal.z + 0.12 * normal.y - 0.09 * normal.x);
            vertices.push({ x, y, z, height, light });
        }
        meshes.push({
            vertices,
            indices: geometry.index?.array,
            color: color.clone().convertLinearToSRGB(),
        });
    }
    const stemColor = new Color(definition.stem.color);
    for (const segment of data.stemSegments) {
        project(
            stem,
            segment.matrix,
            stemColor,
            Math.max(segment.startRadius, 0.04),
            Math.max(segment.endRadius, 0.04),
        );
    }
    const leaf = getPlantLeafGeometry(definition.leaf.type, 'full');
    for (const [index, matrix] of data.leaves.entries()) {
        project(leaf, matrix, data.leafColors[index]);
    }
    const petalColor = new Color(definition.flower.color);
    for (const matrix of data.flowers) project(flower, matrix, petalColor);
    for (const veg of data.vegetables) {
        project(
            getPlantVegetableGeometry(veg.type, 'compact'),
            veg.matrix.scale(temp.setScalar(veg.growth)),
            veg.color,
        );
    }
    if (!Number.isFinite(left)) return null;

    const side = size * SUPERSAMPLE;
    const depth = new Float32Array(side * side).fill(-Infinity);
    const samples = new Uint8ClampedArray(side * side * 4);
    const centerX = (left + right) / 2;
    const centerY = (bottom + top) / 2;
    const extent =
        (Math.max(0.12, right - left, top - bottom) * size) /
        (size - 2 * GUTTER);
    const factor = side / extent;
    for (const { vertices, indices, color } of meshes) {
        for (const v of vertices) {
            v.x = (v.x - centerX) * factor + (side - 1) / 2;
            v.y = (v.y - centerY) * factor + (side - 1) / 2;
        }
        const count = indices?.length ?? vertices.length;
        for (let i = 0; i < count; i += 3) {
            drawTriangle(
                vertices[indices?.[i] ?? i],
                vertices[indices?.[i + 1] ?? i + 1],
                vertices[indices?.[i + 2] ?? i + 2],
                color,
                side,
                depth,
                samples,
            );
        }
    }
    const tile = resolveCoverage(samples, size);
    return tile ? { centerX, centerY, extent, ...tile } : null;
}
