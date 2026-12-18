import { seasonalRoles } from '../scene/seasonalRoles';
import type { AdventPineTier } from './pineAdventShape';

/** The days of Advent: the tree is fully dressed once all are opened. */
export const adventDays = 24;

const { holidayRed, holidayGold, enamelBlue } = seasonalRoles;

/**
 * The dressing of the Advent pine, after the Advent artwork: deep snow
 * with a green hem on every tier, a bauble for every day and a string of
 * warm lights in swags along each hem (owner's pick, 2026-12-18).
 */
export const adventPineDesign = {
    snow: {
        /** The green hem the snow leaves, as a share of a tier's height. */
        green: 0.4,
        /** The most green a tall tier keeps, in garden units. */
        greenLimit: 0.19,
        /** How far the snow's lobes hang into that hem, as a share of it. */
        lobes: 0.42,
        /** Depth of the snow at the tree's fixed winter cover. */
        depth: 0.05,
    },
    ornaments: {
        radius: 0.04,
        /** Under each pin of the light string. */
        pinned: holidayRed,
        /** Under the middle of each swag. */
        hanging: holidayGold,
        /** Takes the place of one hanging bauble on each tier. */
        accent: enamelBlue,
    },
    garland: {
        /** How far a swag hangs between two pins, as a share of the hem. */
        sag: 0.3,
        bulbRadius: 0.017,
        /** Distance between two bulbs along the string. */
        bulbSpacing: 0.125,
    },
} as const;

export type AdventPlacement = { x: number; y: number; z: number };
export type AdventOrnament = AdventPlacement & { color: string };

type TierLayout = {
    tier: AdventPineTier;
    /** Swags of the light string around the tier. */
    swags: number;
    /** Angle of the first pin, where the string hangs highest. */
    phase: number;
    /** Height of the green hem at a pin. */
    green: number;
    /** Lower edge of the snow at an angle around the tier. */
    snowEdge: (angle: number) => number;
    /** Height of the light string at an angle around the tier. */
    string: (angle: number) => number;
};

// The pins of the light string sit in the notches between two snow lobes,
// and so do the baubles under them, so both hang against green.
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
/** Toward the garden camera's home corner: the first bauble hangs here. */
const frontAngle = (5 * Math.PI) / 4;

/**
 * The turn that keeps the dressing's front toward the camera, so the first
 * baubles and lights of Advent show whichever way the tree and the garden
 * are turned. `bearing` is where the camera looks from (`cameraBearing`).
 */
export function adventDressingYaw(bearing: number) {
    return bearing - (Math.PI / 2 - frontAngle);
}

/** How far round the tree an angle is from the front, to either side. */
function fromFront(angle: number) {
    const turn = angle - frontAngle;
    return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** Nearest the front first; of two as near, always the same side first. */
function frontFirst(a: { angle: number }, b: { angle: number }) {
    const [one, other] = [fromFront(a.angle), fromFront(b.angle)];
    return (
        Math.round(Math.abs(one) * 1e6) - Math.round(Math.abs(other) * 1e6) ||
        other - one
    );
}

/** Gap between the snow's edge and the string below it. */
const stringDrop = 0.03;
/** The string and its bulbs stand this far off the foliage. */
const stringClearance = 0.014;

function hash(a: number, b: number) {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return value - Math.floor(value);
}

/** Shares `count` between the tiers by how wide they are, lowest first. */
function shareByWidth(tiers: readonly AdventPineTier[], count: number) {
    const widths = tiers.map((tier) => tier.radius(tier.hem));
    const total = widths.reduce((sum, width) => sum + width, 0);
    const exact = widths.map((width) => (count * width) / total);
    const shares = exact.map(Math.floor);
    const order = exact
        .map((value, index) => ({ index, rest: value - Math.floor(value) }))
        .sort((a, b) => b.rest - a.rest);
    let left = count - shares.reduce((sum, share) => sum + share, 0);
    for (const { index } of order) {
        if (left-- <= 0) break;
        shares[index]++;
    }
    return shares;
}

function layoutTiers(tiers: readonly AdventPineTier[]): TierLayout[] {
    const { snow, garland } = adventPineDesign;
    // Two baubles a swag, one under its pin and one under its middle, make
    // one for every day of Advent.
    const pins = shareByWidth(tiers, adventDays / 2);
    return tiers.map((tier, index) => {
        const swags = pins[index];
        const phase = frontAngle + index * goldenAngle;
        const green = Math.min(
            snow.greenLimit,
            (tier.top - tier.hem) * snow.green,
        );
        const lobe = Math.PI / swags;
        const snowEdge = (angle: number) => {
            const turn =
                (((angle - phase) % (2 * Math.PI)) + 2 * Math.PI) %
                (2 * Math.PI);
            // Each lobe hangs to its own depth and ends in a notch.
            const depth = 0.7 + 0.6 * hash(index, Math.floor(turn / lobe));
            const hang = Math.abs(Math.sin(turn * swags)) ** 1.4;
            return tier.hem + green * (1 - snow.lobes * depth * hang);
        };
        const pin = tier.hem + green - stringDrop;
        const string = (angle: number) =>
            pin -
            garland.sag *
                green *
                Math.abs(Math.sin(((angle - phase) * swags) / 2)) ** 0.9;
        return { tier, swags, phase, green, snowEdge, string };
    });
}

function onTier({ tier }: TierLayout, angle: number, y: number, off: number) {
    const radius = tier.radius(y) + off;
    return { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius };
}

// Hang the baubles a tier at a time from the bottom, and on each tier from
// the front round to the back: the first of Advent all hang in view.
function hangingOrder<T extends { tier: number; angle: number }>(slots: T[]) {
    const byTier = new Map<number, T[]>();
    for (const slot of slots) {
        const group = byTier.get(slot.tier) ?? [];
        group.push(slot);
        byTier.set(slot.tier, group);
    }
    for (const group of byTier.values()) group.sort(frontFirst);
    const ordered: T[] = [];
    for (let round = 0; ordered.length < slots.length; round++) {
        for (const group of byTier.values()) {
            if (round < group.length) ordered.push(group[round]);
        }
    }
    return ordered;
}

export type AdventPineLayout = {
    tiers: TierLayout[];
    /** In the order they are hung, a share of them for every opened day. */
    ornaments: AdventOrnament[];
    /**
     * In the order they light up: tier by tier from the bottom, each from
     * the front round to the back.
     */
    bulbs: (AdventPlacement & { tier: number; angle: number })[];
};

export function layoutAdventPine(
    pine: readonly AdventPineTier[],
): AdventPineLayout {
    const tiers = layoutTiers(pine);
    const { radius, pinned, hanging, accent } = adventPineDesign.ornaments;
    const { bulbRadius, bulbSpacing } = adventPineDesign.garland;
    const slots = tiers.flatMap((layout, tier) => {
        const perTier = layout.swags * 2;
        return Array.from({ length: perTier }, (_, slot) => ({
            tier,
            slot,
            angle: layout.phase + (slot * 2 * Math.PI) / perTier,
        }));
    });
    const ornaments = hangingOrder(slots).map(({ tier, slot, angle }) => {
        const layout = tiers[tier];
        // Low on the hem: under the string, with the bauble's lower
        // edge over the tips of the tier. Lower still under the middle
        // of a swag, where the string hangs down to it.
        const middle = slot % 2 === 1;
        const y = layout.tier.hem + layout.green * (middle ? 0.18 : 0.3);
        const role = slot === 1 ? accent : middle ? hanging : pinned;
        return {
            ...onTier(layout, angle, y, radius * 0.5),
            color: role.albedo,
        };
    });
    const bulbs = tiers.flatMap((layout, tier) => {
        const middle = layout.tier.hem + layout.green / 2;
        const swag = (2 * Math.PI) / layout.swags;
        const spaced = Math.max(
            2,
            Math.round((swag * layout.tier.radius(middle)) / bulbSpacing),
        );
        // An even number leaves the middle of the swag free for a bauble.
        const perSwag = Math.ceil(spaced / 2) * 2;
        return Array.from({ length: layout.swags * perSwag }, (_, index) => {
            const angle = layout.phase + ((index + 0.5) / perSwag) * swag;
            // A bulb hangs just under the string.
            const y = layout.string(angle) - bulbRadius * 0.5;
            return {
                ...onTier(layout, angle, y, stringClearance),
                tier,
                angle,
            };
        }).sort(frontFirst);
    });
    return { tiers, ornaments, bulbs };
}

/** How many of `total` show once `days` of Advent are opened. */
export function adventShare(total: number, days: number) {
    const share = Math.min(1, Math.max(0, days / adventDays));
    return Math.max(0, Math.ceil(total * share - 1e-9));
}

/**
 * The light string of each tier past its lit bulbs to either side of the
 * front, as points to draw a wire through: a closed round when every bulb
 * of the tier is lit.
 */
export function layoutAdventString(layout: AdventPineLayout, lit: number) {
    const samplesPerSwag = 12;
    return layout.tiers.flatMap((tier, index) => {
        const bulbs = layout.bulbs
            .map((bulb, order) => ({ bulb, order }))
            .filter(({ bulb }) => bulb.tier === index);
        const shown = bulbs.filter(({ order }) => order < lit);
        if (!shown.length) return [];
        const closed = shown.length === bulbs.length;
        // The wire runs half a bulb's place past the last lit bulb.
        const past = Math.PI / bulbs.length;
        const sides = shown.map(({ bulb }) => fromFront(bulb.angle));
        const from = closed ? 0 : Math.min(...sides) - past;
        const to = closed ? 2 * Math.PI : Math.max(...sides) + past;
        const swag = (2 * Math.PI) / tier.swags;
        const steps = Math.max(
            2,
            Math.ceil(((to - from) / swag) * samplesPerSwag),
        );
        const points = Array.from(
            { length: closed ? steps : steps + 1 },
            (_, step) => {
                const angle = frontAngle + from + ((to - from) * step) / steps;
                return onTier(tier, angle, tier.string(angle), stringClearance);
            },
        );
        return [{ points, closed }];
    });
}
