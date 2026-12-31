import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FireworkProgramme } from './fireworkProgramme';
import {
    canJoinFireworks,
    type FireworkBurst,
    getFireworkBursts,
    shiftFireworkBursts,
    spreadFireworks,
} from './fireworkSpacing';

function open(...times: number[]): FireworkBurst[] {
    return times.map((at) => ({ at, end: at + 2 }));
}

describe('fireworks that share the sky', () => {
    it('do not open together', () => {
        assert.equal(canJoinFireworks(open(3), open(3.1)), false);
        assert.equal(canJoinFireworks(open(3), open(3.35)), true);
    });

    it('open at most three times in a second', () => {
        assert.equal(canJoinFireworks(open(3.6), open(3, 3.25)), true);
        assert.equal(canJoinFireworks(open(3.6), open(3, 3.25, 3.95)), false);
        assert.equal(canJoinFireworks(open(3.6), open(3, 3.25, 4.05)), true);
    });

    it('leave each other room when many burn for long', () => {
        const long = Array.from({ length: 10 }, (_, index) => ({
            at: index,
            end: 30,
        }));
        assert.equal(canJoinFireworks(open(12), long), false);
        assert.equal(canJoinFireworks(open(12), long.slice(1)), true);
        assert.equal(canJoinFireworks(open(31), long), true);
    });

    it('forget a dense passage that is over', () => {
        const barrage = open(-4, -3.8, -3.6, -3.4, 9);
        assert.equal(canJoinFireworks(open(1), barrage), true);
        assert.equal(
            canJoinFireworks(open(1), shiftFireworkBursts(barrage, -5)),
            false,
        );
    });

    it('only count what opens with a flash', () => {
        const programme: FireworkProgramme = {
            cues: [
                { at: 1, effect: 'fountain' },
                { at: 2, effect: 'comet' },
                { at: 3, effect: 'peony' },
            ],
        };
        assert.deepEqual(
            getFireworkBursts(programme).map(({ at }) => at),
            [3],
        );
    });

    it('spread out when many are lit at once', () => {
        const programme: FireworkProgramme = {
            cues: [
                { at: 1, effect: 'peony' },
                { at: 2.5, effect: 'willow' },
            ],
        };
        const starts = spreadFireworks(programme, 6);
        assert.equal(starts.length, 6);
        const opens = starts
            .flatMap((start) =>
                shiftFireworkBursts(getFireworkBursts(programme), -start),
            )
            .map(({ at }) => at)
            .sort((left, right) => left - right);
        for (const [index, at] of opens.entries()) {
            if (index > 0) assert.ok(at - opens[index - 1] > 0.299);
            if (index > 2) assert.ok(at - opens[index - 3] > 0.999);
        }
    });
});
