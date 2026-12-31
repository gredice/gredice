import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getNewYearShowStore } from '../newYear/newYearShowStore';
import { newYearShowTotalSeconds } from '../newYear/newYearShowTimeline';
import { createGameState } from '../useGameState';
import { getFireworkBoxLaunchStore } from './fireworkBoxLaunchStore';
import {
    canLightFireworkBoxes,
    endFireworkBoxesForNewYearShow,
    lightFireworkBox,
} from './lightFireworkBox';

function createStore(
    options: Partial<Parameters<typeof createGameState>[0]> = {},
) {
    return createGameState({
        appBaseUrl: '',
        freezeTime: null,
        isMock: false,
        winterMode: 'winter',
        ...options,
    });
}

const place = {
    block: { id: 'box', name: 'FireworkBoxFinale' },
    stackHeight: 0.4,
    stackPosition: { x: 3, z: -2 },
};

describe('lighting a firework box', () => {
    it('launches it once from the top of the open box', () => {
        const gameStore = createStore();
        assert.equal(lightFireworkBox({ ...place, gameStore }), true);
        assert.equal(lightFireworkBox({ ...place, gameStore }), false);
        assert.deepEqual(
            getFireworkBoxLaunchStore(gameStore).getState().launches,
            [
                {
                    id: 1,
                    blockId: 'box',
                    box: 'FireworkBoxFinale',
                    position: { x: 3, y: 0.4 + 0.55, z: -2 },
                },
            ],
        );
    });

    it('leaves other blocks alone', () => {
        const gameStore = createStore();
        const block = { id: 'ball', name: 'BeachBall' };
        assert.equal(lightFireworkBox({ ...place, block, gameStore }), false);
        assert.deepEqual(
            getFireworkBoxLaunchStore(gameStore).getState().launches,
            [],
        );
    });

    it('works in the own garden and in a sandbox, not in a staged or public one', () => {
        const canLight = (options?: Parameters<typeof createStore>[0]) =>
            canLightFireworkBoxes(createStore(options).getState());
        assert.equal(canLight(), true);
        assert.equal(
            canLight({
                authenticatedGardenQueriesEnabled: false,
                isMock: true,
                localSandboxStorageKey: 'sandbox',
            }),
            true,
        );
        assert.equal(canLight({ isMock: true }), false);
        assert.equal(
            canLight({ authenticatedGardenQueriesEnabled: false }),
            false,
        );
    });

    it('waits until the New Year show and its recap are over', () => {
        const gameStore = createStore();
        const show = getNewYearShowStore(gameStore).getState;
        const stages = new Set<string>();
        show().start();
        for (const seconds of [0, 6, 30, newYearShowTotalSeconds + 1]) {
            show().advanceTo(seconds);
            stages.add(show().stage);
            assert.equal(lightFireworkBox({ ...place, gameStore }), false);
        }
        assert.ok(stages.has('fireworks') && stages.has('finished'));
        show().closeRecap();
        assert.equal(lightFireworkBox({ ...place, gameStore }), true);
    });

    it('goes out when the New Year show starts', () => {
        const gameStore = createStore();
        const { getState } = getFireworkBoxLaunchStore(gameStore);
        const other = { id: 'other', name: 'FireworkBoxRing' };
        lightFireworkBox({ ...place, gameStore });
        lightFireworkBox({ ...place, block: other, gameStore });
        const stop = endFireworkBoxesForNewYearShow(gameStore);
        assert.equal(getState().launches.length, 2);
        getNewYearShowStore(gameStore).getState().start();
        assert.deepEqual(getState().launches, []);
        stop();
    });
});
