import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createFireworkShow } from '../newYear/fireworks/fireworkShow';
import {
    fireworkEffects,
    getFireworkProgrammeSeconds,
    resolveFireworkCue,
} from './fireworkProgramme';

describe('firework programmes', () => {
    it('can use every effect the New Year show fires', () => {
        const fired = createFireworkShow().map(({ kind, shape }) =>
            kind === 'shape' ? `shape:${shape}` : kind,
        );
        const offered = new Set<string>(fireworkEffects);
        assert.deepEqual(
            [...new Set(fired)].filter((effect) => !offered.has(effect)),
            [],
        );
        // The show has to fire each at least once, or it has no tuning.
        for (const effect of fireworkEffects) {
            assert.ok(resolveFireworkCue({ at: 1, effect }).size > 0, effect);
        }
    });

    it('take size, colours and climb from the show', () => {
        const shell = createFireworkShow().find(({ kind }) => kind === 'palm');
        const cue = resolveFireworkCue({ at: 3, effect: 'palm', scale: 0.5 });
        assert.ok(shell);
        assert.equal(cue.size, shell.size * 0.5);
        assert.deepEqual(cue.colors, shell.colors);
        assert.equal(cue.climb, shell.launchSeconds);
    });

    it('end with the last ember, not with the last cue', () => {
        const seconds = getFireworkProgrammeSeconds({
            cues: [
                { at: 1, effect: 'willow' },
                { at: 2, effect: 'comet' },
            ],
        });
        assert.equal(
            seconds,
            getFireworkProgrammeSeconds({
                cues: [{ at: 1, effect: 'willow' }],
            }),
        );
    });
});
