import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { seasonCycle } from '../scene/seasonState';
import type { WinterMode } from '../useGameState';
import {
    adventPineScale,
    adventPineSnow,
    adventPineSnowSlopes,
    pineAdventWinterSnow,
    resolvePineAdventSnowOverride,
} from './pineAdventSnow';

const winterGardens: WinterMode[] = ['winter', 'holiday'];

describe('advent pine snow', () => {
    it('covers the shoulders, dusts the sides and leaves green tips on both crowns', () => {
        // The source normals already account for the narrow pine scale.
        // The overlay applies the object matrix again, before interpolation.
        const [width, height] = adventPineScale;
        function facingUp(up: number) {
            const x = Math.sqrt(1 - up * up) * width * width;
            const y = up * height * height;
            return Math.fround(y / Math.hypot(x, y));
        }
        for (const [range, tip, side, shoulder] of [
            [adventPineSnowSlopes.classic, 0.2, 0.24, 0.65],
            [adventPineSnowSlopes.clustered, 0.4, 0.45, 0.86],
        ] as const) {
            assert.ok(facingUp(tip) < Math.fround(range[0]));
            assert.ok(facingUp(side) > Math.fround(range[0]));
            assert.ok(facingUp(side) < Math.fround(range[1]));
            assert.ok(facingUp(shoulder) > Math.fround(range[1]));
        }
        assert.ok(
            adventPineSnow.maxThickness *
                pineAdventWinterSnow *
                adventPineSnow.coverageMultiplier <
                0.02,
        );
    });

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
