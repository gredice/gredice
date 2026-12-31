import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fireworkShapeNames } from '../newYear/fireworks/fireworkShapes';
import { fireworkLifeSeconds } from '../newYear/fireworks/fireworkShow';
import { fireworkBoxes, getFireworkBox } from './fireworkBoxes';
import { createFireworkBoxLaunchStore } from './fireworkBoxLaunchStore';

describe('firework boxes', () => {
    it('hold every effect of the New Year show, each in one box', () => {
        const expected = [
            ...Object.keys(fireworkLifeSeconds).filter(
                (kind) => kind !== 'shape',
            ),
            ...fireworkShapeNames.map((shape) => `shape:${shape}`),
        ];
        const effects = fireworkBoxes.flatMap((box) => [...box.effects]);
        assert.deepEqual([...effects].sort(), expected.sort());
    });

    it('are found by their block name', () => {
        assert.equal(
            getFireworkBox('FireworkBoxRing')?.name,
            'FireworkBoxRing',
        );
        assert.equal(getFireworkBox('BeachBall'), undefined);
    });
});

describe('firework box launches', () => {
    const launch = {
        blockId: 'a',
        box: 'FireworkBoxRing',
        position: { x: 0, y: 1, z: 0 },
    } as const;

    it('ignores a box that is still firing', () => {
        const store = createFireworkBoxLaunchStore();
        assert.equal(store.getState().launch(launch), true);
        assert.equal(store.getState().launch(launch), false);
        assert.equal(
            store.getState().launch({ ...launch, blockId: 'b' }),
            true,
        );
        assert.equal(store.getState().launches.length, 2);
    });

    it('lets a box fire again once it has finished', () => {
        const store = createFireworkBoxLaunchStore();
        store.getState().launch(launch);
        const [first] = store.getState().launches;
        assert.ok(first);
        store.getState().finish(first.id);
        assert.equal(store.getState().launch(launch), true);
        assert.notEqual(store.getState().launches[0]?.id, first.id);
    });
});
