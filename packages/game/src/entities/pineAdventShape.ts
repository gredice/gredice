import { adventPineSkirts } from '../scene/foliageClusters';

/**
 * One tier of the Advent tree as its snow, lights and ornaments see it.
 * Heights are in the tree's own space, where the ground is at -1, and radii
 * in garden units.
 */
export type AdventPineTier = {
    /** The tier's lower edge. */
    hem: number;
    /** Where the tier above covers it: that tier's hem, or the tree's tip. */
    top: number;
    /** Where the tier itself ends, inside the tier above. */
    tip: number;
    /** How far the tier reaches from the trunk at a height. */
    radius: (y: number) => number;
};

// Rim radius, base, top and top radius of each tier of Pine.glb, as built
// by PINE_TIERS in assets/scripts/party-pass-nature.py (heights above the
// ground).
const smoothTiers = [
    [0.4, 0.3, 1.02, 0.104],
    [0.328, 0.76, 1.46, 0.08],
    [0.248, 1.2, 2.08, 0],
] as const;

// A tier's outline from its rim up, as pine_tier_profile builds it. The
// scallops of the rim (up to 8.5% in and out) are left out.
function smoothTierOutline([
    rim,
    base,
    top,
    topRadius,
]: (typeof smoothTiers)[number]) {
    const start = base + 0.11;
    const outline: [radius: number, height: number][] = [
        [rim, base + 0.05],
        [0.95 * rim, start],
    ];
    for (const t of topRadius > 0 ? [0.3, 0.6, 0.85] : [0.3, 0.6]) {
        outline.push([
            0.95 * rim +
                (topRadius - 0.95 * rim) * t +
                0.05 * rim * Math.sin(Math.PI * t),
            start + (top - start) * t,
        ]);
    }
    if (topRadius > 0) outline.push([topRadius, top]);
    // The last tier ends in a rounded tip instead of under another tier.
    else outline.push([0.065, top - 0.075], [0.032, top - 0.022], [0, top]);
    return outline;
}

/** Stand-off for what hangs on the smooth tiers, past their scallops. */
const smoothPineClearance = 0.012;

const smoothPineTiers: AdventPineTier[] = smoothTiers.map((tier, index) => {
    const outline = smoothTierOutline(tier);
    return {
        hem: tier[1] + 0.05 - 1,
        top: (smoothTiers[index + 1]?.[1] ?? tier[2] - 0.05) + 0.05 - 1,
        tip: tier[2] - 1,
        radius(y) {
            const height = y + 1;
            let radius = outline[0][0];
            for (let i = 1; i < outline.length; i++) {
                const [from, low] = outline[i - 1];
                const [to, high] = outline[i];
                if (height <= low) break;
                radius =
                    from +
                    (to - from) * Math.min(1, (height - low) / (high - low));
            }
            return radius + smoothPineClearance;
        },
    };
});

/**
 * The tiers of the tree the Advent pine draws: the four skirts of leaf
 * sprays, or the three smooth tiers of the model.
 */
export function getAdventPineTiers(clustered: boolean): AdventPineTier[] {
    return clustered ? adventPineSkirts : smoothPineTiers;
}
