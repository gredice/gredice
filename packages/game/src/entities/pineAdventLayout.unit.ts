import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { seasonalRoles } from '../scene/seasonalRoles';
import {
    adventDays,
    adventDressingYaw,
    adventPineDesign,
    adventShare,
    layoutAdventPine,
    layoutAdventString,
} from './pineAdventLayout';
import { getAdventPineTiers } from './pineAdventShape';

const trees = [
    ['leaf sprays', getAdventPineTiers(true)],
    ['smooth tiers', getAdventPineTiers(false)],
] as const;
const turn = Math.PI * 2;

function distance(
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number },
) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

describe('advent pine layout', () => {
    it('has four skirts of leaf sprays and three smooth tiers, each under the next', () => {
        assert.deepEqual(
            trees.map(([, tiers]) => tiers.length),
            [4, 3],
        );
        for (const [name, tiers] of trees) {
            for (const [index, tier] of tiers.entries()) {
                assert.ok(tier.top > tier.hem, name);
                const above = tiers[index + 1];
                if (above) {
                    assert.equal(tier.top, above.hem, name);
                    // The tier above overhangs this one where it starts.
                    assert.ok(above.radius(above.hem) > tier.radius(tier.top));
                }
                assert.ok(tier.radius(tier.hem) > tier.radius(tier.top));
            }
            // The tree stands on a 1×1 tile and ends under the star.
            assert.ok(tiers[0].radius(tiers[0].hem) < 0.5, name);
            const tip = tiers[tiers.length - 1];
            assert.ok(tip.top > 1 && tip.top < 1.14, name);
            assert.ok(tip.radius(tip.top) < 0.05, name);
        }
    });

    it('hangs a share of the baubles and lights for every opened day', () => {
        assert.equal(adventDays, 24);
        for (const total of [12, 24, 57]) {
            assert.equal(adventShare(total, 0), 0);
            assert.equal(adventShare(total, 1), Math.ceil(total / 24));
            assert.equal(adventShare(total, 24), total);
            assert.equal(adventShare(total, 30), total);
            for (let day = 1; day <= 24; day++) {
                assert.ok(
                    adventShare(total, day) >= adventShare(total, day - 1),
                );
            }
        }
        // One bauble for every opened day.
        assert.equal(adventShare(24, 7), 7);
    });

    it('turns its front toward the camera from any side of the garden', () => {
        const [bottom] = layoutAdventPine(trees[0][1]).tiers;
        // The first pin, where the first bauble hangs.
        const front = [Math.cos(bottom.phase), Math.sin(bottom.phase)];
        for (let quarter = -4; quarter <= 4; quarter += 0.5) {
            const bearing = (quarter * Math.PI) / 2;
            const yaw = adventDressingYaw(bearing);
            // A turn about the vertical, as a group's rotation.y applies it.
            const x = front[0] * Math.cos(yaw) + front[1] * Math.sin(yaw);
            const z = -front[0] * Math.sin(yaw) + front[1] * Math.cos(yaw);
            assert.ok(Math.abs(x - Math.sin(bearing)) < 1e-9);
            assert.ok(Math.abs(z - Math.cos(bearing)) < 1e-9);
        }
        // No turn at the garden camera's home corner.
        assert.ok(Math.abs(adventDressingYaw((-3 * Math.PI) / 4)) < 1e-9);
    });
    for (const [tree, tiers] of trees) {
        const layout = layoutAdventPine(tiers);
        const { radius, pinned, hanging, accent } = adventPineDesign.ornaments;
        const bulb = adventPineDesign.garland.bulbRadius;

        it(`${tree}: the snow leaves a lobed green hem on every tier`, () => {
            for (const { tier, green, snowEdge } of layout.tiers) {
                assert.ok(green >= 0.12 && green <= 0.23);
                let low = Infinity;
                let high = -Infinity;
                for (let step = 0; step < 720; step++) {
                    const edge = snowEdge((step / 720) * turn);
                    low = Math.min(low, edge);
                    high = Math.max(high, edge);
                }
                // Notches reach the full hem; lobes hang into it but
                // never to the tips of the tier.
                assert.ok(Math.abs(high - (tier.hem + green)) < 1e-3);
                assert.ok(low > tier.hem + green * 0.35);
                assert.ok(high - low > green * 0.2);
                assert.ok(high < tier.top);
            }
        });

        it(`${tree}: the light string swags over the hem under the snow`, () => {
            for (const {
                tier,
                swags,
                phase,
                snowEdge,
                string,
            } of layout.tiers) {
                assert.ok(swags >= 2);
                for (let step = 0; step < 720; step++) {
                    const angle = (step / 720) * turn;
                    assert.ok(string(angle) < snowEdge(angle) + 0.035);
                    assert.ok(string(angle) > tier.hem + 0.02);
                }
                // Pinned in the notch, hanging lowest halfway to the next.
                const pin = string(phase);
                const middle = string(phase + turn / swags / 2);
                assert.ok(Math.abs(snowEdge(phase) - 0.03 - pin) < 1e-6);
                assert.ok(pin - middle > 0.03);
            }
        });

        it(`${tree}: baubles hang round every tier, clear of each other and of the string`, () => {
            // One for every day of Advent.
            assert.equal(layout.ornaments.length, adventDays);
            const colors = new Set<string>(
                [pinned, hanging, accent].map((role) => role.albedo),
            );
            const used = new Map<string, number>();
            for (const [index, ornament] of layout.ornaments.entries()) {
                assert.ok(colors.has(ornament.color));
                used.set(ornament.color, (used.get(ornament.color) ?? 0) + 1);
                for (const other of layout.ornaments.slice(index + 1)) {
                    assert.ok(distance(ornament, other) > radius * 2.4);
                }
                for (const light of layout.bulbs) {
                    assert.ok(
                        distance(ornament, light) > radius + bulb,
                        `bauble ${index} touches a bulb`,
                    );
                }
                // Inside the tile, and no lower than the tier's tips.
                assert.ok(Math.hypot(ornament.x, ornament.z) < 0.5);
            }
            // Holiday red leads and gold follows. The blue accent stays
            // small: one bauble a tier.
            assert.deepEqual(Object.fromEntries(used), {
                [seasonalRoles.holidayRed.albedo]: 12,
                [seasonalRoles.holidayGold.albedo]: 12 - layout.tiers.length,
                [seasonalRoles.enamelBlue.albedo]: layout.tiers.length,
            });
            // The first baubles go on different tiers, lowest first, and
            // all of them hang at the front, where the camera looks from.
            const [first, second] = layout.ornaments;
            assert.ok(first.x < 0 && first.z < 0);
            assert.ok(second.y > first.y + 0.2);
            const front = layout.tiers[0].phase;
            const facing = layout.ornaments.map(
                ({ x, z }) =>
                    (x * Math.cos(front) + z * Math.sin(front)) /
                    Math.hypot(x, z),
            );
            for (const [index, side] of facing.entries()) {
                if (index < layout.tiers.length) assert.ok(side > 0.7);
                // The back of the tree is dressed last.
                if (index >= adventDays - layout.tiers.length)
                    assert.ok(side < -0.7);
            }
        });

        it(`${tree}: the string lights up tier by tier, each from the front round to the back`, () => {
            const total = layout.bulbs.length;
            assert.ok(total >= 30 && total <= 90, String(total));
            const front = layout.tiers[0].phase;
            const side = (angle: number) =>
                Math.abs(
                    Math.atan2(
                        Math.sin(angle - front),
                        Math.cos(angle - front),
                    ),
                );
            for (const [index, light] of layout.bulbs.entries()) {
                const next = layout.bulbs[index + 1];
                if (!next) continue;
                assert.ok(next.tier >= light.tier);
                if (next.tier === light.tier)
                    assert.ok(side(next.angle) >= side(light.angle) - 1e-6);
            }
            for (const tier of layout.tiers.keys()) {
                const round = layout.bulbs
                    .filter((light) => light.tier === tier)
                    .sort((a, b) => a.angle - b.angle);
                for (const [index, light] of round.entries()) {
                    const gap = distance(
                        light,
                        round[(index + 1) % round.length],
                    );
                    assert.ok(gap > bulb * 3 && gap < 0.24, String(gap));
                }
            }
            assert.deepEqual(layoutAdventString(layout, 0), []);
            for (const lit of [1, 3, 6]) {
                const some = layoutAdventString(layout, lit);
                assert.equal(some.length, 1);
                assert.equal(some[0].closed, false);
                const { points } = some[0];
                // The wire passes every lit bulb, to both sides of the
                // front, and ends before the next unlit one.
                for (const light of layout.bulbs.slice(0, lit)) {
                    assert.ok(
                        Math.min(...points.map((p) => distance(p, light))) <
                            0.05,
                    );
                }
                const ends = [points[0], points[points.length - 1]];
                assert.ok(distance(ends[0], ends[1]) > 0.05);
                for (const end of ends) {
                    assert.ok(
                        Math.min(
                            ...layout.bulbs
                                .slice(0, lit)
                                .map((light) => distance(end, light)),
                        ) < 0.12,
                    );
                }
            }
            const all = layoutAdventString(layout, total);
            assert.equal(all.length, layout.tiers.length);
            for (const { closed, points } of all) {
                assert.ok(closed);
                assert.ok(points.length >= 24);
            }
        });
    }
});
