import {
    type BufferAttribute,
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Uint16BufferAttribute,
    Uint32BufferAttribute,
    Vector3,
} from 'three';
import { seasonalRoles } from '../scene/seasonalRoles';
import { snowTerrainSide } from './snowTerrainSides';

type EdgeInfo = {
    start: number;
    end: number;
    count: number;
};

const cache = new WeakMap<
    BufferGeometry,
    Map<number | undefined, BufferGeometry>
>();
const sources = new WeakMap<BufferGeometry, BufferGeometry>();

export function getSnowOverlaySource(geometry: BufferGeometry) {
    return sources.get(geometry);
}
const upVector = new Vector3(0, 1, 0);
const terrainSnowAlbedo = new Color(seasonalRoles.snow.albedo);
const scratchA = new Vector3();
const scratchB = new Vector3();
const scratchEdge = new Vector3();
const scratchOut = new Vector3();
const scratchMid = new Vector3();
const scratchCenter = new Vector3();
const scratchDir = new Vector3();

function getAttributeClone<T extends BufferAttribute>(
    geometry: BufferGeometry,
    name: string,
) {
    const attr = geometry.getAttribute(name) as T | undefined;
    if (!attr) {
        throw new Error(`Geometry is missing required attribute "${name}"`);
    }
    return attr;
}

const sharedPlace = 1e4;
const sameFacing = 0.98;

/**
 * Whether the snow runs on over an open edge: another face of the mesh meets
 * it there and faces the same way, as at a texture seam or between two parts
 * of one flat top. The snow stands equally high on both, so a side there
 * would only draw a line across it.
 */
function createContinuedEdgeTest(
    edges: ReadonlyMap<string, EdgeInfo>,
    positions: BufferAttribute,
    normals: BufferAttribute,
) {
    const place = (vertex: number) =>
        [positions.getX(vertex), positions.getY(vertex), positions.getZ(vertex)]
            .map((value) => Math.round(value * sharedPlace))
            .join(',');
    const placed = new Map<string, EdgeInfo[]>();
    const ordered = (edge: EdgeInfo) => {
        const start = place(edge.start);
        const end = place(edge.end);
        return start < end
            ? { key: `${start}|${end}`, first: edge.start, last: edge.end }
            : { key: `${end}|${start}`, first: edge.end, last: edge.start };
    };
    for (const edge of edges.values()) {
        if (edge.count !== 1) continue;
        const { key } = ordered(edge);
        const group = placed.get(key);
        if (group) group.push(edge);
        else placed.set(key, [edge]);
    }
    const facesAlike = (a: number, b: number) =>
        scratchA
            .fromBufferAttribute(normals, a)
            .dot(scratchB.fromBufferAttribute(normals, b)) > sameFacing;
    return (edge: EdgeInfo) => {
        const { key, first, last } = ordered(edge);
        return (placed.get(key) ?? []).some((other) => {
            if (other === edge) return false;
            const match = ordered(other);
            return (
                facesAlike(first, match.first) && facesAlike(last, match.last)
            );
        });
    };
}

export function createSnowOverlayGeometry(
    source: BufferGeometry,
    hiddenTerrainSides?: number,
): BufferGeometry {
    let variants = cache.get(source);
    if (!variants) {
        variants = new Map();
        cache.set(source, variants);
    }
    const cached = variants.get(hiddenTerrainSides);
    if (cached) {
        return cached;
    }

    const workingGeometry = source.clone();
    if (!workingGeometry.getAttribute('normal')) {
        workingGeometry.computeVertexNormals();
    }
    workingGeometry.computeBoundingBox();
    const boundingBox = workingGeometry.boundingBox;
    if (!boundingBox) {
        throw new Error(
            'Unable to resolve geometry bounding box for snow overlay.',
        );
    }

    const positionAttr = getAttributeClone<BufferAttribute>(
        workingGeometry,
        'position',
    );
    const normalAttr = getAttributeClone<BufferAttribute>(
        workingGeometry,
        'normal',
    );
    const uvAttr = workingGeometry.getAttribute('uv') as
        | BufferAttribute
        | undefined;

    const vertexCount = positionAttr.count;
    const positions: number[] = Array.from(positionAttr.array);
    const normals: number[] = Array.from(normalAttr.array);
    const snowLayers: number[] = new Array(vertexCount).fill(1);
    const skirts: number[] = new Array(vertexCount).fill(0);
    const terrainTint =
        hiddenTerrainSides === undefined
            ? undefined
            : new Array<number>(vertexCount * 3).fill(1);
    const paint = terrainTint && workingGeometry.getAttribute('color');
    if (terrainTint && paint) {
        // Keep the track's painted grooves visible through lying snow.
        // Neutral snow keeps the same tint as the unpainted tile beside it.
        for (let i = 0; i < vertexCount; i++) {
            terrainTint[i * 3] =
                1 + (paint.getX(i) / terrainSnowAlbedo.r - 1) * 0.35;
            terrainTint[i * 3 + 1] =
                1 + (paint.getY(i) / terrainSnowAlbedo.g - 1) * 0.35;
            terrainTint[i * 3 + 2] =
                1 + (paint.getZ(i) / terrainSnowAlbedo.b - 1) * 0.35;
        }
    }
    const uvs: number[] | undefined = uvAttr
        ? Array.from(uvAttr.array)
        : undefined;

    const indexAttr = workingGeometry.getIndex();
    const sourceIndices: number[] = indexAttr
        ? Array.from(indexAttr.array as ArrayLike<number>)
        : Array.from({ length: vertexCount }, (_, index) => index);
    const indices = hiddenTerrainSides === undefined ? sourceIndices : [];

    const edges = new Map<string, EdgeInfo>();
    const registerEdge = (start: number, end: number) => {
        const key = start < end ? `${start}_${end}` : `${end}_${start}`;
        const existing = edges.get(key);
        if (existing) {
            existing.count += 1;
        } else {
            edges.set(key, { start, end, count: 1 });
        }
    };

    for (let i = 0; i < sourceIndices.length; i += 3) {
        const a = sourceIndices[i];
        const b = sourceIndices[i + 1];
        const c = sourceIndices[i + 2];
        // Terrain's cover is a cap with a skirt on exposed tile edges.
        // Its walls and the hard normals within a track are not snow edges.
        if (hiddenTerrainSides !== undefined) {
            if (
                Math.min(
                    normalAttr.getY(a),
                    normalAttr.getY(b),
                    normalAttr.getY(c),
                ) <= 0.5
            )
                continue;
            indices.push(a, b, c);
        }
        registerEdge(a, b);
        registerEdge(b, c);
        registerEdge(c, a);
    }

    boundingBox.getCenter(scratchCenter);

    let nextVertexIndex = vertexCount;
    const pushVertex = (position: Vector3, normal: Vector3, layer: number) => {
        positions.push(position.x, position.y, position.z);
        normals.push(normal.x, normal.y, normal.z);
        snowLayers.push(layer);
        skirts.push(1);
        terrainTint?.push(1, 1, 1);
        if (uvs) {
            uvs.push(0, 0);
        }
        return nextVertexIndex++;
    };

    const continues =
        hiddenTerrainSides === undefined
            ? createContinuedEdgeTest(edges, positionAttr, normalAttr)
            : undefined;
    edges.forEach((edge) => {
        if (edge.count !== 1 || continues?.(edge)) {
            return;
        }

        const { start, end } = edge;
        if (hiddenTerrainSides !== undefined) {
            const side = snowTerrainSide(positionAttr, start, end);
            if (!side || side & hiddenTerrainSides) return;
        }
        const vertexA = scratchA.fromBufferAttribute(positionAttr, start);
        const vertexB = scratchB.fromBufferAttribute(positionAttr, end);

        scratchEdge.subVectors(vertexB, vertexA);
        if (scratchEdge.lengthSq() < 1e-8) {
            return;
        }

        if (hiddenTerrainSides === undefined) {
            // The side of the slab rises from the edge with the snow on the
            // face inside it, so it takes that face's normals and closes
            // against its top at any depth. It shows from outside.
            const normalA = scratchOut.fromBufferAttribute(normalAttr, start);
            const normalB = scratchMid.fromBufferAttribute(normalAttr, end);
            const topA = pushVertex(vertexA, normalA, 1);
            const topB = pushVertex(vertexB, normalB, 1);
            const baseB = pushVertex(vertexB, normalB, 0);
            const baseA = pushVertex(vertexA, normalA, 0);
            indices.push(topA, baseB, topB, topA, baseA, baseB);
            return;
        }

        scratchOut.crossVectors(scratchEdge, upVector).normalize();
        if (scratchOut.lengthSq() < 1e-8) {
            return;
        }

        scratchMid.addVectors(vertexA, vertexB).multiplyScalar(0.5);
        scratchDir.subVectors(scratchMid, scratchCenter);
        if (scratchDir.dot(scratchOut) < 0) {
            scratchOut.negate();
        }

        const topA = pushVertex(vertexA, scratchOut, 1);
        const topB = pushVertex(vertexB, scratchOut, 1);
        const baseB = pushVertex(vertexB, scratchOut, 0);
        const baseA = pushVertex(vertexA, scratchOut, 0);

        // Only the outside of a terrain skirt should be seen.
        indices.push(topA, baseB, topB, topA, baseA, baseB);
    });

    const result = new BufferGeometry();
    result.setAttribute('position', new Float32BufferAttribute(positions, 3));
    result.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    result.setAttribute(
        'aSnowLayer',
        new Float32BufferAttribute(snowLayers, 1),
    );
    result.setAttribute('aSnowSkirt', new Float32BufferAttribute(skirts, 1));
    if (uvs) {
        result.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    }
    if (terrainTint) {
        result.setAttribute(
            'aSnowTerrainTint',
            new Float32BufferAttribute(terrainTint, 3),
        );
    }

    const IndexAttributeCtor =
        positions.length / 3 > 65535
            ? Uint32BufferAttribute
            : Uint16BufferAttribute;
    result.setIndex(new IndexAttributeCtor(indices, 1));
    result.computeBoundingBox();
    result.computeBoundingSphere();

    variants.set(hiddenTerrainSides, result);
    sources.set(result, source);
    // All consumers share this overlay. Keep it cached for a source that is
    // uploaded again after dispose (for example during React effect replay).
    source.addEventListener('dispose', () => result.dispose());
    return result;
}
