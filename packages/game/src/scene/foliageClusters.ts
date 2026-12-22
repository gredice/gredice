import { Box3, type BufferGeometry, MathUtils, Vector3 } from 'three';
import { SeededRNG } from '../generators/plant/lib/rng';
import type { LeafyStage } from './autumnCanopy';
import type { LeafKind } from './foliageLod';

type Branch = {
    rng: SeededRNG;
    detail: number;
    anchor: Vector3;
    out: Vector3;
    addLeaf: (
        index: number,
        angle: number,
        length: number,
        tone: number,
        tint: number,
        width: number,
        rise: number,
        kind?: LeafKind,
    ) => void;
};

/** A loose leaf of the model has fewer vertices than this. */
const massVertices = 24;

// The separate masses of a crown model: the bounds of each connected part,
// in the order of their first vertex. A loose leaf is not a mass. It
// widens the mass nearest to it.
function crownMasses(source: BufferGeometry) {
    const position = source.getAttribute('position');
    const parent = Array.from({ length: position.count }, (_, i) => i);
    function find(i: number) {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    }
    const index = source.index;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
        const a = find(index?.getX(i) ?? i);
        for (let k = 1; k < 3; k++) {
            const b = find(index?.getX(i + k) ?? i + k);
            parent[Math.max(a, b)] = Math.min(a, b);
        }
    }
    const parts = new Map<number, { bounds: Box3; vertices: number }>();
    const point = new Vector3();
    for (let i = 0; i < position.count; i++) {
        const root = find(i);
        let part = parts.get(root);
        if (!part) {
            part = { bounds: new Box3(), vertices: 0 };
            parts.set(root, part);
        }
        part.bounds.expandByPoint(point.fromBufferAttribute(position, i));
        part.vertices++;
    }
    const all = Array.from(parts.values());
    const masses = all.filter((part) => part.vertices >= massVertices);
    const grown = masses.map((mass) => mass.bounds.clone());
    for (const leaf of all) {
        if (leaf.vertices >= massVertices || !masses.length) continue;
        leaf.bounds.getCenter(point);
        let nearest = 0;
        for (let i = 1; i < masses.length; i++)
            if (
                masses[i].bounds.distanceToPoint(point) <
                masses[nearest].bounds.distanceToPoint(point)
            )
                nearest = i;
        grown[nearest].union(leaf.bounds);
    }
    return grown;
}

// The source supplies only the envelope and seasonal palette. Distribute
// bunches at golden-angle intervals so adjacent rows never form a seam.
// A crown of several masses (`masses`, the seasonal maple) gets them round
// each mass, less the ones that another mass covers.
export function growRoundCrown(
    branch: Branch,
    source: BufferGeometry,
    scale: Vector3,
    small: boolean,
    broadLength: number,
    stage: LeafyStage,
    masses = false,
) {
    const position = source.getAttribute('position');
    // The crowns are coloured by height. Sort once and walk downward
    // with the groups, including when the maple switches to its overview.
    const byHeight = Array.from({ length: position.count }, (_, i) => i).sort(
        (a, b) => position.getY(b) - position.getY(a),
    );
    const whole = new Box3();
    const point = new Vector3();
    for (let i = 0; i < position.count; i++)
        whole.expandByPoint(point.fromBufferAttribute(position, i));
    const parts = masses ? crownMasses(source) : [];
    const envelopes = (parts.length > 1 ? parts : [whole]).flatMap((bounds) => {
        if (bounds.isEmpty()) return [];
        const radius = bounds
            .getSize(new Vector3())
            .multiply(scale)
            .multiplyScalar(0.5);
        if (Math.min(radius.x, radius.y, radius.z) <= 0) return [];
        const centre = bounds.getCenter(new Vector3()).multiply(scale);
        return [{ bounds, radius, centre }];
    });
    for (const envelope of envelopes)
        growMass(
            branch,
            envelope,
            envelopes,
            position,
            byHeight,
            scale,
            small,
            broadLength,
            stage,
        );
}

type Envelope = { bounds: Box3; radius: Vector3; centre: Vector3 };

function growMass(
    { rng, detail, anchor, out, addLeaf }: Branch,
    { bounds, radius, centre }: Envelope,
    envelopes: Envelope[],
    position: BufferGeometry['attributes'][string],
    byHeight: number[],
    scale: Vector3,
    small: boolean,
    broadLength: number,
    stage: LeafyStage,
) {
    // Measure the cover of the other masses before this one grows taller.
    const others = envelopes
        .filter((other) => other.bounds !== bounds)
        .map(({ centre, radius }) => ({ centre, radius: radius.clone() }));
    const point = new Vector3();
    const inner = new Vector3();
    const originalHeight = radius.y;
    radius = radius.clone();
    centre = centre.clone();
    radius.y *= small ? 1.14 : 1.04;
    centre.y += radius.y - originalHeight;
    const size = (small ? 0.82 : 1) * 1.2;
    const area =
        (radius.x * radius.y + radius.y * radius.z + radius.x * radius.z) / 3;
    // The seasonal meshes already position the remaining leaves on the
    // branches. Open gaps within that smaller envelope as the tree thins.
    const sparse = stage === 'sparse';
    const density = sparse ? 0.64 : stage === 'thinning' ? 0.82 : 1;
    const leafLength = Math.min(broadLength * size, Math.sqrt(area) * 0.84);
    // Overview and Low start with a leaf-only crown sized for the first
    // shadow pass, before the screen-space index reductions can run.
    // The last scattered blades on bare branches keep their own pattern.
    const compact = detail <= 0.35;
    const multi = envelopes.length > 1;
    let groups: number;
    if (!compact) {
        groups = Math.ceil(
            (600 * area * density * (0.54 + 0.46 * detail)) / (size * size),
        );
    } else if (sparse) {
        groups = multi ? 3 : 8;
    } else {
        // One round crown gets 40 bunches. Split that budget across a
        // maple's pads, leaving enough folds to close the smallest pad.
        groups = Math.ceil((multi ? Math.max(12, 270 * area) : 40) * density);
    }
    const offset = rng.nextFloat() * Math.PI * 2;

    const down = new Vector3();
    // A small mass of a crown cannot hide a leaf as long as itself.
    const innerLength = Math.min(
        7.9 * Math.sqrt(area / groups) * density,
        (compact ? (multi ? 1.5 : 1.2) : 1.1) * Math.sqrt(area),
    );
    let row = 0;
    for (let k = 0; k < groups; k++) {
        const y = 1 - (2 * k + 1) / groups;
        const azimuth = offset + k * Math.PI * (3 - Math.sqrt(5));
        const r = Math.sqrt(1 - y * y);
        const x = r * Math.cos(azimuth),
            z = r * Math.sin(azimuth);
        out.set(x, y, z).divide(radius).normalize();
        point.set(x, y, z).multiply(radius).add(centre);
        // Bunches inside a neighbouring mass would never be seen.
        if (
            others.some(
                (other) =>
                    inner
                        .copy(point)
                        .sub(other.centre)
                        .divide(other.radius)
                        .lengthSq() < 0.7,
            )
        )
            continue;
        const taper = MathUtils.smoothstep(y, 0.12, 0.96);
        const angle = rng.nextRange(-0.74, 0.74);
        down.set(0, -1, 0)
            .projectOnPlane(out)
            .normalize()
            .applyAxisAngle(out, angle);
        const length =
            leafLength * (1 - 0.2 * taper) * rng.nextRange(0.92, 1.17);
        const rise = rng.nextRange(0.06, 0.38) + (compact ? 0.08 : 0);
        const tint = rng.nextRange(0.72, 1.42);
        const light = (0.69 + rise * 1.24) * rng.nextRange(0.89, 1.16);
        const height =
            (bounds.min.y + bounds.max.y) * 0.5 +
            (y * originalHeight) / scale.y;
        while (
            row + 1 < byHeight.length &&
            position.getY(byHeight[row + 1]) >= height
        )
            row++;
        const i = byHeight[row];
        if (sparse) {
            // Stagger the last leaves around a common root. Each blade
            // keeps its fold and tip even at the lowest level of detail.
            anchor.copy(centre).lerp(point, rng.nextRange(0.48, 0.78));
            const spread = rng.nextRange(0.82, 1.16);
            for (let j = -1; j <= 1; j++) {
                addLeaf(
                    i,
                    angle + j * spread,
                    length * rng.nextRange(0.84, 1.13),
                    light * rng.nextRange(0.92, 1.16),
                    tint,
                    0.44,
                    rise + 0.12,
                    'blade',
                );
            }
            anchor.addScaledVector(down, 0.34 * length);
            addLeaf(
                i,
                angle + Math.PI + rng.nextRange(-0.45, 0.45),
                length * 1.18,
                light * 0.82,
                tint,
                0.48,
                rise,
                'blade',
            );
            continue;
        }
        // A shaded, folded leaf spans the back of each bunch. Widen it
        // slightly when there are fewer bunches on Medium.
        anchor
            .copy(point)
            .addScaledVector(down, -innerLength * 0.49)
            .addScaledVector(out, -innerLength * (compact ? 0.15 : 0.245));
        addLeaf(
            i,
            angle,
            innerLength,
            light * (compact ? 1 : 0.87),
            tint,
            compact ? 0.6 : 0.51,
            0,
            'support',
        );
        // On the overview, wider folded leaves fill the silhouette. Keep
        // one raised blade above each, just at the top on small maple pads.
        if (compact && y < (multi ? 0.6 : -0.4)) continue;
        // The underside also has leaves, but fewer raised tips.
        anchor
            .copy(point)
            .addScaledVector(down, -0.28 * length)
            .addScaledVector(out, -0.06 * length);
        const count = compact ? 1 : taper > 0.62 ? 2 : 3;
        for (let j = 0; j < count; j++) {
            const turn = (j - (count - 1) / 2) * (count === 2 ? 1.47 : 1.03);
            addLeaf(
                i,
                angle + turn,
                length * rng.nextRange(0.85, 1.12),
                light * rng.nextRange(0.9, 1.08),
                tint,
                0.425,
                rise,
                compact ? 'blade' : 'fan',
            );
        }
        if (compact || y < -0.55) continue;
        addLeaf(
            i,
            angle + Math.PI + rng.nextRange(-0.48, 0.48),
            length * 0.86,
            light * 0.96,
            tint,
            0.41,
            rise * 0.76,
            'reverseFan',
        );
        anchor.copy(point).addScaledVector(down, -0.65 * length);
        const tips = taper > 0.62 || detail < 1 || stage === 'thinning' ? 1 : 2;
        for (let j = 0; j < tips; j++) {
            const turn = (j - (tips - 1) / 2) * 0.97;
            addLeaf(
                i,
                angle + turn + rng.nextRange(-0.16, 0.16),
                length * rng.nextRange(0.63, 0.85),
                light * rng.nextRange(1.02, 1.28),
                tint,
                0.4,
                0.22 + rise * 1.1,
                'accent',
            );
        }
    }
}

export type PineSeed = 'evergreen' | 'slender';

// The block ID picks a shared shape, independent of placement, quality
// and draw order. Only the two shape seeds ever generate geometry.
export function getPineSeed(blockId: string): PineSeed {
    return new SeededRNG(blockId).nextFloat() < 0.5 ? 'evergreen' : 'slender';
}

export function groupPinesBySeed<T extends { block: { id: string } }>(
    instances: T[] | undefined,
    variants: boolean,
) {
    const groups = new Map<PineSeed, T[]>();
    if (!instances?.length) return groups;
    if (!variants) return groups.set('evergreen', instances);
    for (const instance of instances) {
        const seed = getPineSeed(instance.block.id);
        const group = groups.get(seed);
        if (group) group.push(instance);
        else groups.set(seed, [instance]);
    }
    return groups;
}

// Base, evergreen radius, slender radius and height in garden units.
const pineSkirts = [
    [-0.575, 0.435, 0.377, 0.59],
    [-0.17, 0.36, 0.314, 0.56],
    [0.22, 0.28, 0.26, 0.535],
    [0.575, 0.218, 0.218, 0.54],
] as const;

function pineRadius(radius: number, curve: number, t: number) {
    return radius * (1 - t) * (1 + t * curve);
}

// Room for the slight drop and raised fold of the hanging leaves.
const adventPineClearance = 0.035;

function adventSkirtRadius(
    [base, radius, , height]: (typeof pineSkirts)[number],
    y: number,
) {
    const t = Math.min(1, Math.max(-0.1, (y - base) / height));
    return (
        pineRadius(radius, base > 0.5 ? -0.21 : 0.26, t) + adventPineClearance
    );
}

/**
 * The broad evergreen's skirts as the Advent tree's snow, lights and
 * ornaments see them: each from its hem up to the hem of the skirt above
 * (the tip on the last one), with how far its sprays reach at a height.
 * `tip` is where the skirt itself ends, inside the skirt above.
 */
export const adventPineSkirts = pineSkirts.map((skirt, index) => ({
    hem: skirt[0],
    top: pineSkirts[index + 1]?.[0] ?? skirt[0] + skirt[3],
    tip: skirt[0] + skirt[3],
    radius: (y: number) => adventSkirtRadius(skirt, y),
}));

// Four overlapping skirts of drooping sprays. Each starts in shade
// beneath the skirt above and flares out into a bright scalloped hem.
export function growPineBoughs(
    { rng, detail, anchor, out, addLeaf }: Branch,
    i: number,
    seed: string,
) {
    const slender = seed === 'slender';
    const compact = detail < 0.65;
    for (const [base, broad, slim, height] of pineSkirts) {
        const radius = slender ? slim : broad;
        const upper = base > 0.5;
        const bands = upper ? 5 : compact ? 3 : 4;
        // Fill the shoulders under each overhang with wider sprays. Both
        // shapes keep the same taper and width on the exposed top tier.
        const spread = upper ? 1 : slender ? 1.1 : 1.24;
        const curve = upper ? -0.21 : slender ? 0 : 0.26;
        const profile = (t: number) => pineRadius(radius, curve, t);
        const spacing = compact ? 0.65 : detail < 1 ? 0.55 : 0.46;
        const phase = rng.nextRange(0, Math.PI * 2);
        for (let band = 0; band < bands; band++) {
            const tip = upper && band === bands - 1;
            const progress = (band + 1) / bands;
            const width = profile(progress);
            const nextRadius = profile(band / bands);
            const reach = Math.hypot(nextRadius - width, height / bands);
            const slope = ((nextRadius - width) * bands) / height;
            const count = Math.max(
                7,
                Math.ceil(
                    (Math.PI * 2 * nextRadius) / (reach * spread * spacing),
                ),
            );
            for (let j = 0; j < count; j++) {
                const turn = ((j + band * 0.43) * Math.PI * 2) / count + phase;
                const x = Math.cos(turn),
                    z = Math.sin(turn);
                const drop =
                    (Math.sin(turn * 6) * 0.041 + rng.nextRange(-0.02, 0.02)) *
                    (1 - progress);
                out.set(x, slope, z).normalize();
                anchor.set(
                    x * width,
                    base + progress * height + drop,
                    z * width,
                );
                const tone =
                    (upper ? 1 - 0.16 * progress : 1.26 - progress * 1.08) *
                    rng.nextRange(0.8, 1.22);
                const tint = rng.nextRange(0.82, 1.27);
                // Long, narrow leaves at the tip overlap the row below
                // while folding closer to the axis at their shared apex.
                const length =
                    reach * rng.nextRange(1.42, 1.59) * (tip ? 1.15 : 1);
                if (band === bands - 1)
                    anchor.addScaledVector(out, 0.09 * length);
                addLeaf(
                    i,
                    0,
                    length,
                    tone * 0.87,
                    tint,
                    tip ? 0.19 : (compact ? 0.4 : 0.325) * spread,
                    tip ? -0.135 : 0,
                    tip ? 'tip' : 'bough',
                );
                const needleStride = compact ? 3 : detail < 1 ? 2 : 1;
                if (band < bands - 1 && j % needleStride === 0) {
                    const side = j % 2 ? 1 : -1;
                    addLeaf(
                        i,
                        side * rng.nextRange(0.08, 0.32),
                        length * rng.nextRange(0.77, 1.045),
                        tone * 1.14,
                        tint,
                        0.18,
                        rng.nextRange(0.06, 0.13),
                        'needle',
                    );
                }
            }
        }
    }
}
