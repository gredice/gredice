import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { seasonCycle } from '../scene/seasonState';
import { snowCoverRules } from '../snow/snowCoverRules';
import type { WinterMode } from '../useGameState';
import { adventPineDesign, layoutAdventPine } from './pineAdventLayout';
import { getAdventPineTiers } from './pineAdventShape';
import {
    adventPineSnow,
    pineAdventWinterSnow,
    resolvePineAdventSnowOverride,
} from './pineAdventSnow';
import { createAdventSnowCapGeometry } from './pineAdventSnowCaps';

const winterGardens: WinterMode[] = ['winter', 'holiday'];

describe('advent pine snow', () => {
    it('lifts every face of a cap by the design depth at the winter cover', () => {
        assert.ok(
            Math.abs(
                adventPineSnow.winterAmount -
                    pineAdventWinterSnow * adventPineSnow.coverageMultiplier,
            ) < 1e-9,
        );
        // Opaque at the winter cover, not a see-through dusting.
        assert.ok(adventPineSnow.winterAmount > snowCoverRules.opaqueFrom);
        // No normal looks further down than the cover range.
        assert.ok(adventPineSnow.slopeRange[1] < -1);
    });
    for (const clustered of [true, false]) {
        it(`${clustered ? 'leaf sprays' : 'smooth tiers'}: caps every tier down to a rolled lip`, () => {
            const layout = layoutAdventPine(getAdventPineTiers(clustered));
            const { depth } = adventPineDesign.snow;
            for (const thinTip of [false, true]) {
                const caps = createAdventSnowCapGeometry(
                    layout,
                    depth,
                    thinTip,
                );
                const { position, normal, aSnowLayer, aSnowSkirt } =
                    caps.attributes;
                assert.ok(caps.index && caps.index.count % 3 === 0);
                assert.ok(caps.index.count / 3 < 4200);
                let lowest = Infinity;
                let highest = -Infinity;
                let rolled = 0;
                let thinnest = 1;
                for (let i = 0; i < position.count; i++) {
                    const length = Math.hypot(
                        normal.getX(i),
                        normal.getY(i),
                        normal.getZ(i),
                    );
                    assert.ok(Math.abs(length - 1) < 1e-4);
                    // Lifted, a face moves out from the trunk or up.
                    const out =
                        normal.getX(i) * position.getX(i) +
                        normal.getZ(i) * position.getZ(i);
                    assert.ok(out > -1e-6);
                    if (normal.getY(i) < -0.05) rolled++;
                    assert.equal(aSnowSkirt.getX(i), 0);
                    thinnest = Math.min(thinnest, aSnowLayer.getX(i));
                    lowest = Math.min(lowest, position.getY(i));
                    highest = Math.max(highest, position.getY(i));
                }
                // The lip turns down past the tier's slope to close on it.
                assert.ok(rolled >= 48 * layout.tiers.length);
                assert.equal(thinnest, thinTip ? Math.fround(0.3) : 1);
                // From above the green hem of the lowest tier to the tip.
                const [bottom] = layout.tiers;
                assert.ok(lowest > bottom.tier.hem + bottom.green * 0.35);
                const tip = layout.tiers[layout.tiers.length - 1].tier.top;
                assert.ok(highest >= tip && highest < tip + 0.03);
                caps.dispose();
            }
        });
    }

    it('keeps the fixed winter cover in winter', () => {
        assert.equal(pineAdventWinterSnow, 0.7);
        assert.equal(
            resolvePineAdventSnowOverride({
                season: 'winter',
                winterMode: 'summer',
            }),
            pineAdventWinterSnow,
        );
    });

    it('follows the lying snow in spring, summer and autumn', () => {
        for (const season of seasonCycle) {
            if (season === 'winter') continue;
            assert.equal(
                resolvePineAdventSnowOverride({
                    season,
                    winterMode: 'summer',
                }),
                undefined,
                season,
            );
        }
    });

    it('keeps the winter cover in a winter or holiday garden', () => {
        for (const season of seasonCycle) {
            for (const winterMode of winterGardens) {
                assert.equal(
                    resolvePineAdventSnowOverride({ season, winterMode }),
                    pineAdventWinterSnow,
                    `${season} ${winterMode}`,
                );
            }
        }
    });
});
