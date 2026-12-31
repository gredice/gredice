import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGameState } from '../useGameState';
import { getFireworkBoxLaunchStore } from './fireworkBoxLaunchStore';
import { canLightFireworkBoxes, lightFireworkBox } from './lightFireworkBox';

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
});
