import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { OrthographicCamera } from 'three';
import {
    fireworkEffects,
    getFireworkProgrammeSeconds,
} from '../fireworks/fireworkProgramme';
import { getFireworkQuality } from '../fireworks/fireworkQuality';
import { createFireworkStage } from '../fireworks/fireworkStage';
import { gameQualityProfiles } from '../scene/gameQuality';
import { type FireworkBoxName, fireworkBoxes } from './fireworkBoxes';
import { fireworkBoxProgrammes } from './fireworkBoxProgrammes';

const camera = new OrthographicCamera(-640, 640, 400, -400, 0.01, 10_000);
camera.zoom = 100;
camera.position.set(100, 100, 100);
camera.lookAt(0, 0, 0);

/** The most quads in one frame when a box is lit so many times at once. */
function getPeak(
    box: FireworkBoxName,
    count: number,
    { capacity, density }: { capacity: number; density: number },
) {
    const stage = createFireworkStage({
        calm: false,
        capacity,
        density,
        limit: count,
        sound: null,
    });
    for (let id = 1; id <= count; id += 1) {
        stage.add({
            id,
            points: { box: { x: 0, y: 0, z: 0 } },
            programme: fireworkBoxProgrammes[box],
            seed: id,
        });
    }
    let peak = 0;
    while (!stage.isEmpty()) {
        stage.update({ camera, delta: 0.1, look: 'glow' });
        peak = Math.max(peak, stage.getStarCount());
    }
    stage.dispose();
    return peak;
}

describe('the programme of a firework box', () => {
    it('together show every effect the New Year show has', () => {
        const used = new Set<string>(
            Object.values(fireworkBoxProgrammes).flatMap(({ cues }) =>
                cues.map(({ effect }) => effect),
            ),
        );
        // A new effect in the show needs a box: see docs/fireworks.md.
        assert.deepEqual(
            fireworkEffects.filter((effect) => !used.has(effect)),
            [],
        );
    });

    for (const { effects, name } of fireworkBoxes) {
        const programme = fireworkBoxProgrammes[name];

        it(`${name} fires what its box promises, and nothing else`, () => {
            const used = new Set<string>(
                programme.cues.map(({ effect }) => effect),
            );
            assert.deepEqual([...used].sort(), [...effects].sort());
        });

        it(`${name} lasts 10 to 20 seconds`, () => {
            const seconds = getFireworkProgrammeSeconds(programme);
            assert.ok(seconds >= 10 && seconds <= 20, `${seconds} seconds`);
        });

        it(`${name} opens at most three fireworks in any second`, () => {
            const opens = programme.cues.map(({ at }) => at);
            for (const from of opens) {
                const near = opens.filter((at) => at >= from && at < from + 1);
                assert.ok(near.length <= 3, `${near.length} from ${from} s`);
            }
        });
    }

    it('is by far the biggest in the finale box', () => {
        const roomy = { capacity: 20_000, density: 1 };
        const finale = getPeak('FireworkBoxFinale', 1, roomy);
        for (const { name } of fireworkBoxes) {
            if (name === 'FireworkBoxFinale') continue;
            assert.ok(getPeak(name, 1, roomy) < finale * 0.7, name);
        }
    });

    it('has room for as many finales as each quality allows', () => {
        for (const profile of Object.values(gameQualityProfiles)) {
            const quality = getFireworkQuality(profile);
            const peak = getPeak('FireworkBoxFinale', quality.limit, quality);
            assert.ok(
                peak < quality.capacity,
                `${profile.tier}: ${peak} of ${quality.capacity}`,
            );
        }
    });
});

describe('a garden without a lit box', () => {
    it('loads neither the effects nor three.js for them', () => {
        const source = readFileSync(
            new URL('./FireworkBoxLaunches.tsx', import.meta.url),
            'utf8',
        );
        const loaded = [
            ...source.matchAll(/^import (?!type )[\s\S]*?from '([^']+)';/gm),
        ].map(([, from]) => from);
        assert.deepEqual(loaded, [
            'react',
            'zustand',
            './fireworkBoxLaunchStore',
        ]);
        assert.match(source, /import\('\.\/scene\/FireworkBoxScene'\)/);
    });
});
