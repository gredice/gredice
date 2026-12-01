import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { seasonCycle } from '../scene/seasonState';
import type { WinterMode } from '../useGameState';
import {
    pineAdventWinterSnow,
    resolvePineAdventSnowOverride,
} from './pineAdventSnow';

const winterGardens: WinterMode[] = ['winter', 'holiday'];

describe('advent pine snow', () => {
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
