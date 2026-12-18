import type { BufferGeometry } from 'three';
import { leafRimSize } from '../scene/foliageLod';
import { isPineWood } from '../scene/foliagePreview';
import { type AdventPineLayout, adventPineDesign } from './pineAdventLayout';
import { adventPineScale } from './pineAdventSnow';
import { adventSnowCapTuck } from './pineAdventSnowCaps';

/** A spray: its root on the bough, its rim and its raised fold. */
const leafVertices = leafRimSize('bough') + 1;
/** Leaves rest this far under the snow's own resting surface. */
const under = 0.004;

/**
 * The Advent pine's leaves as they lie under its snow caps.
 *
 * A spray stands off its tier by more than the snow is deep, so some would
 * stick out through a cap, different ones at every turn of the tree and
 * more of them where a lower quality draws fewer, larger sprays. Under a
 * cap the snow weighs them down: each tier's own leaves are drawn in to
 * the surface its cap rests on. The hem under the snow's edge and the hem
 * of the tier above, which hangs over the cap, are left as they are.
 *
 * Returns null for a crown that is not leaf sprays. `press` writes the
 * leaves pressed or at rest into the geometry, which the crown owns.
 */
export function createAdventLeafPress(
    geometry: BufferGeometry,
    layout: AdventPineLayout,
) {
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    if (!position || !uv) return null;
    let first = 0;
    while (first < position.count && isPineWood(uv.getX(first))) first++;
    if (first === position.count || (position.count - first) % leafVertices)
        return null;

    const [scaleX, , scaleZ] = adventPineScale;
    const { lobes } = adventPineDesign.snow;
    const rest = Float32Array.from(position.array);
    const pressed = Float32Array.from(rest);
    const reach = (vertex: number) =>
        Math.hypot(rest[vertex * 3] * scaleX, rest[vertex * 3 + 2] * scaleZ);

    for (let leaf = first; leaf < position.count; leaf += leafVertices) {
        // A leaf belongs to the tier its root grows from.
        const rootY = rest[leaf * 3 + 1];
        const rootReach = reach(leaf);
        let own: AdventPineLayout['tiers'][number] | undefined;
        let nearest = Infinity;
        for (const candidate of layout.tiers) {
            const { hem, tip, radius } = candidate.tier;
            if (rootY < hem - 0.05 || rootY > tip + 0.1) continue;
            const distance = Math.abs(rootReach - radius(rootY));
            if (distance < nearest) {
                nearest = distance;
                own = candidate;
            }
        }
        if (!own) continue;
        const { tier, green } = own;
        // Snow lies everywhere above the shallowest lobe and nowhere below
        // the deepest: the leaves give way between the two.
        const notch = tier.hem + green;
        const none = notch - green * lobes * 1.3;
        const full = notch - green * lobes * 0.7;
        const top = tier.top + adventSnowCapTuck;
        for (let vertex = leaf; vertex < leaf + leafVertices; vertex++) {
            const y = rest[vertex * 3 + 1];
            if (y <= none || y > top) continue;
            const out = reach(vertex);
            const limit = tier.radius(y) - under;
            if (out <= limit) continue;
            const weight = Math.min(1, (y - none) / (full - none));
            const eased = weight * weight * (3 - 2 * weight);
            const scale = (out + (limit - out) * eased) / out;
            pressed[vertex * 3] *= scale;
            pressed[vertex * 3 + 2] *= scale;
        }
    }

    return {
        rest,
        pressed,
        press(down: boolean) {
            position.array.set(down ? pressed : rest);
            position.needsUpdate = true;
        },
    };
}
