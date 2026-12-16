import { BufferGeometry, Float32BufferAttribute, type Mesh } from 'three';
import { mod4 } from './terrainRim/terrainShapes';

// Keep one shape per combination of exposed sides for the life of the GLB.
// The lip and ice each have only two ends, so they share across rotations.
const variants = new WeakMap<Mesh, Map<number | string, Mesh>>();

function cliffVariant(
    source: Mesh,
    mask: number | string,
    build: () => BufferGeometry,
) {
    if (!mask) return source;
    let shapes = variants.get(source);
    if (!shapes) {
        shapes = new Map();
        variants.set(source, shapes);
    }
    const cached = shapes.get(mask);
    if (cached) return cached;
    const mesh = source.clone(false);
    mesh.geometry = build();
    shapes.set(mask, mesh);
    source.geometry.addEventListener('dispose', () => mesh.geometry.dispose());
    return mesh;
}

export function getWinterCliffCap(source: Mesh, open: number) {
    return cliffVariant(source, open, () => {
        // The lip rises through the cap at x = 0.449. Tuck the plane into
        // that shoulder instead of leaving square corners over the round.
        const cap = source.geometry.clone();
        const p = cap.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i);
            const z = p.getZ(i);
            if (open & (x > 0 ? 1 : 4)) p.setX(i, Math.sign(x) * 0.45);
            if (open & (z > 0 ? 8 : 2)) p.setZ(i, Math.sign(z) * 0.45);
        }
        cap.computeBoundingBox();
        cap.computeBoundingSphere();
        return cap;
    });
}

export function getWinterCliffRun(
    source: Mesh,
    { open, inner }: { open: number; inner: number },
    side: number,
    icicleScale = 1,
) {
    // Each run faces +X. Its +Z end turns towards the preceding side.
    const outer =
        (open & (1 << mod4(side - 1)) ? 1 : 0) |
        (open & (1 << mod4(side + 1)) ? 2 : 0);
    const flush =
        (inner & (1 << side) ? 1 : 0) | (inner & (1 << mod4(side + 1)) ? 2 : 0);
    if (!outer && !flush && icicleScale === 1) return source;
    return cliffVariant(source, `${outer}:${flush}:${icicleScale}`, () =>
        roundEnds(source.geometry, outer, flush, icicleScale),
    );
}

// The GLB sweeps the snow lip and the blue ledge between z = ±0.5. At an
// exposed corner each side turns through half the round. Sweep its actual
// profile (including normals for lying snow) up to the shared diagonal.
function roundEnds(
    source: BufferGeometry,
    outer: number,
    flush: number,
    icicleScale: number,
) {
    const p = source.getAttribute('position');
    const n = source.getAttribute('normal');
    const color = source.getAttribute('color');
    const index = source.getIndex();
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const vertices = new Map<number, number>();
    const steps = 2;
    const pivot = 0.41;
    function end(i: number) {
        const z = p.getZ(i);
        return z === 0.5 ? 1 : z === -0.5 ? 2 : 0;
    }
    function vertex(i: number, step = 0) {
        const key = i + step * p.count;
        const cached = vertices.get(key);
        if (cached !== undefined) return cached;
        const next = positions.length / 3;
        vertices.set(key, next);
        if (end(i) & flush) {
            // Over the final 9 cm the snow rolls up to the neighbouring
            // cap and the recessed blue ledge meets its perpendicular mate.
            const x = p.getX(i);
            const y = p.getY(i);
            const top = step && y > 0.37;
            const face = step && x > 0.47 && y < 0.38;
            const seam = face && y > 0.31 && y < 0.33;
            const z = Math.sign(p.getZ(i)) * (step ? 0.5 : pivot);
            positions.push(face ? 0.5 : x, top ? 0.4 : seam ? 0.32 : y, z);
            if (top) normals.push(0, 1, 0);
            else normals.push(n.getX(i), n.getY(i), 0);
        } else if (end(i) & outer) {
            const angle = (step / steps) * (Math.PI / 4);
            const dx = Math.cos(angle);
            const dz = Math.sign(p.getZ(i)) * Math.sin(angle);
            const radius = p.getX(i) - pivot;
            positions.push(
                pivot + dx * radius,
                p.getY(i),
                Math.sign(p.getZ(i)) * pivot + dz * radius,
            );
            normals.push(n.getX(i) * dx, n.getY(i), n.getX(i) * dz);
        } else if (!end(i) && icicleScale !== 1) {
            // Only the hanging icicles are clear of both end planes.
            positions.push(
                p.getX(i),
                0.29 + (p.getY(i) - 0.29) * icicleScale,
                p.getZ(i),
            );
            const ny = n.getY(i) / icicleScale;
            const length = Math.hypot(n.getX(i), ny, n.getZ(i));
            normals.push(n.getX(i) / length, ny / length, n.getZ(i) / length);
        } else {
            positions.push(p.getX(i), p.getY(i), p.getZ(i));
            normals.push(n.getX(i), n.getY(i), n.getZ(i));
        }
        colors.push(color.getX(i), color.getY(i), color.getZ(i));
        return next;
    }
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
        const a = index?.getX(i) ?? i;
        const b = index?.getX(i + 1) ?? i + 1;
        const c = index?.getX(i + 2) ?? i + 2;
        // Drop the flat end face. Each remaining edge on this end belongs
        // to exactly one side triangle, which gives the winding of the arc.
        if (end(a) & (outer | flush) && end(a) === end(b) && end(a) === end(c))
            continue;
        indices.push(vertex(a), vertex(b), vertex(c));
        for (const [u, v] of [
            [a, b],
            [b, c],
            [c, a],
        ]) {
            if (!(end(u) & (outer | flush)) || end(u) !== end(v)) continue;
            const segments = end(u) & flush ? 1 : steps;
            for (let s = 0; s < segments; s++) {
                const f = vertex(u, s);
                const g = vertex(v, s);
                const h = vertex(u, s + 1);
                indices.push(g, f, h, g, h, vertex(v, s + 1));
            }
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
