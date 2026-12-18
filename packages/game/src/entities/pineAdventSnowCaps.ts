import { BufferGeometry, Float32BufferAttribute, Vector2 } from 'three';
import type { AdventPineLayout } from './pineAdventLayout';

const segments = 48;
const bodyRings = 5;
const lipRings = 4;
/** The rounded lip turns a little past a quarter, to tuck under itself. */
const lipTurn = (100 * Math.PI) / 180;
/** The cap ends this far up the tier above, out of sight under its hem. */
export const adventSnowCapTuck = 0.04;

/**
 * The Advent tree's snow: one cap for each tier, from under the hem of the
 * tier above down to a lobed edge that leaves the tier's own hem green.
 *
 * Each cap lies on the tier and is lifted along its normals by the snow
 * material, so it grows with the snow that lies and is a thin dusting when
 * little does. Its last rings share a place and fan their normals from the
 * tier's outward normal to down its slope: lifted, they roll the edge into
 * a rounded lip that closes on the foliage.
 */
export function createAdventSnowCapGeometry(
    layout: AdventPineLayout,
    /** Snow depth at the fixed winter cover, to place the lip's foot. */
    depth: number,
    /** Under the star the tip keeps only a thin cover. */
    thinTip: boolean,
) {
    const positions: number[] = [];
    const normals: number[] = [];
    const layers: number[] = [];
    const indices: number[] = [];
    const outward = new Vector2();
    const down = new Vector2();

    layout.tiers.forEach(({ tier, snowEdge }, tierIndex) => {
        const last = tierIndex === layout.tiers.length - 1;
        const top = last ? tier.top : tier.top + adventSnowCapTuck;
        const first = positions.length / 3;
        const rings = bodyRings + lipRings + 1;
        for (let segment = 0; segment < segments; segment++) {
            const angle = (segment / segments) * Math.PI * 2;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            // The lip rolls down from here to the snow's edge.
            const lip = snowEdge(angle) + depth * 0.75;
            for (let ring = 0; ring < rings; ring++) {
                const body = Math.min(ring, bodyRings) / bodyRings;
                const y = top + (lip - top) * body;
                const radius = Math.max(0.003, tier.radius(y));
                const slope =
                    (tier.radius(y + 0.01) - tier.radius(y - 0.01)) / 0.02;
                outward.set(1, Math.max(0, -slope)).normalize();
                down.set(Math.max(0, -slope), -1).normalize();
                const turn =
                    (Math.max(0, ring - bodyRings) / lipRings) * lipTurn;
                const out =
                    outward.x * Math.cos(turn) + down.x * Math.sin(turn);
                const up = outward.y * Math.cos(turn) + down.y * Math.sin(turn);
                positions.push(cos * radius, y, sin * radius);
                normals.push(cos * out, up, sin * out);
                layers.push(last && thinTip ? Math.min(1, 0.3 + body * 2) : 1);
            }
        }
        for (let segment = 0; segment < segments; segment++) {
            const a = first + segment * rings;
            const b = first + ((segment + 1) % segments) * rings;
            for (let ring = 0; ring < rings - 1; ring++) {
                indices.push(a + ring, b + ring, a + ring + 1);
                indices.push(b + ring, b + ring + 1, a + ring + 1);
            }
        }
        if (last) {
            // Close the tip with a rounded crown.
            const pole = positions.length / 3;
            positions.push(0, top + tier.radius(top) * 0.5, 0);
            normals.push(0, 1, 0);
            layers.push(thinTip ? 0.3 : 1);
            for (let segment = 0; segment < segments; segment++) {
                indices.push(
                    pole,
                    first + ((segment + 1) % segments) * rings,
                    first + segment * rings,
                );
            }
        }
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('aSnowLayer', new Float32BufferAttribute(layers, 1));
    geometry.setAttribute(
        'aSnowSkirt',
        new Float32BufferAttribute(new Float32Array(layers.length), 1),
    );
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
