import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    createFireworkPoints,
    resolveGameProfileFireworks,
} from './profileFireworks';

const nothing = {
    at: undefined,
    count: undefined,
    fire: undefined,
    hold: undefined,
    point: undefined,
};

describe('the fireworks of the game profile', () => {
    it('stay off without a known box or effect', () => {
        assert.equal(resolveGameProfileFireworks(nothing), undefined);
        assert.equal(
            resolveGameProfileFireworks({ ...nothing, fire: 'Dynamite' }),
            undefined,
        );
    });

    it('fire a box or one effect from a chosen second', () => {
        const request = resolveGameProfileFireworks({
            at: '7.5',
            count: '3',
            fire: 'FireworkBoxRing',
            hold: '1',
            point: '1,2,3',
        });
        assert.equal(request?.at, 7.5);
        assert.equal(request?.hold, true);
        assert.equal(request?.positions.length, 3);
        assert.deepEqual(request?.positions[0], { x: 1, y: 2, z: 3 });
        assert.equal(
            resolveGameProfileFireworks({ ...nothing, fire: 'shape:heart' })
                ?.play,
            'shape:heart',
        );
    });

    it('ignore numbers that are none', () => {
        const request = resolveGameProfileFireworks({
            at: 'soon',
            count: '99',
            fire: 'peony',
            hold: undefined,
            point: 'here',
        });
        assert.equal(request?.at, 0);
        assert.equal(request?.hold, false);
        assert.deepEqual(request?.positions, createFireworkPoints(6));
    });
});
