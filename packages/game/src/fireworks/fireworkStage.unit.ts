import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OrthographicCamera } from 'three';
import type { FireworkProgramme } from './fireworkProgramme';
import { createFireworkSound } from './fireworkSound';
import {
    createFireworkStage,
    type FireworkRun,
    fireworkStaggerSeconds,
} from './fireworkStage';

const frame = 1 / 60;
const camera = new OrthographicCamera(-640, 640, 400, -400, 0.01, 10_000);
camera.zoom = 100;
camera.position.set(100, 100, 100);
camera.lookAt(0, 0, 0);

const programme: FireworkProgramme = {
    cues: [{ at: 1, effect: 'peony', climb: 0.8 }],
};

function setUp({ limit = 2 } = {}) {
    const played: { file: string; volume: number }[] = [];
    const ended: FireworkRun['id'][] = [];
    const sound = createFireworkSound((file, { volume }) => {
        if (volume > 0) played.push({ file, volume });
    });
    const stage = createFireworkStage({
        calm: false,
        capacity: 4_000,
        density: 1,
        limit,
        sound,
    });
    return {
        ended,
        played,
        stage,
        light(id: number, run: Partial<FireworkRun> = {}) {
            stage.add({
                id,
                onEnd: () => ended.push(id),
                points: { box: { x: id, y: 0, z: 0 } },
                programme,
                ...run,
            });
        },
        run(seconds: number, look: 'glow' | 'paint' = 'glow') {
            for (let left = seconds; left > 0; left -= frame) {
                stage.update({ camera, delta: frame, look });
            }
        },
    };
}

describe('the fireworks stage', () => {
    it('ends each programme once, after its last ember', () => {
        const { ended, light, run, stage } = setUp();
        light(1);
        run(3);
        assert.ok(stage.getStarCount() > 0);
        assert.deepEqual(ended, []);
        run(3);
        assert.deepEqual(ended, [1]);
        assert.equal(stage.isEmpty(), true);
        run(0.1);
        assert.equal(stage.getStarCount(), 0);
        assert.deepEqual(ended, [1]);
    });

    it('plays as many as its limit, and the rest in their order', () => {
        const { ended, light, run, stage } = setUp({ limit: 2 });
        for (const id of [1, 2, 3, 4]) light(id);
        run(1);
        assert.deepEqual([...stage.readProgress().keys()], [1, 2]);
        run(4);
        assert.deepEqual([...stage.readProgress().keys()], [3, 4]);
        run(6);
        assert.deepEqual(ended, [1, 2, 3, 4]);
    });

    it('keeps two that are lit together apart', () => {
        const { light, run, stage } = setUp();
        light(1);
        light(2);
        run(1);
        const progress = stage.readProgress();
        const gap = (progress.get(1) ?? 0) - (progress.get(2) ?? 0);
        assert.ok(gap >= fireworkStaggerSeconds - 0.001);
        assert.ok(gap < fireworkStaggerSeconds + 0.1);
    });

    it('sparks on a box that waits', () => {
        const { light, run, stage } = setUp({ limit: 1 });
        // Its first cue is far away, so only the fuse can draw.
        light(1, { programme: { cues: [{ at: 60, effect: 'peony' }] } });
        light(2);
        run(0.5);
        assert.ok(stage.getStarCount() > 0);
    });

    it('waits for the viewer after a long gap', () => {
        const { light, run, stage } = setUp();
        light(1);
        run(0.5);
        stage.update({ camera, delta: 90, look: 'glow' });
        assert.ok((stage.readProgress().get(1) ?? 99) < 1.1);
    });

    it('goes on from the second it is given', () => {
        const { light, run, stage } = setUp();
        light(1, { startAt: 2 });
        run(0.1);
        assert.ok((stage.readProgress().get(1) ?? 0) >= 2);
    });

    it('stands still on a held second', () => {
        const { ended, light, run, stage } = setUp();
        light(1, { hold: true, startAt: 2 });
        run(10);
        assert.equal(stage.readProgress().get(1), 2);
        assert.deepEqual(ended, []);
        stage.remove(1);
        run(0.1);
        assert.equal(stage.getStarCount(), 0);
    });

    it('thins the sounds of several programmes and lowers them', () => {
        const alone = setUp({ limit: 4 });
        alone.light(1);
        alone.run(5);
        const crowd = setUp({ limit: 4 });
        for (const id of [1, 2, 3, 4]) {
            crowd.light(id, { startAt: 0 });
        }
        crowd.run(5);
        // Four rockets and bursts in one moment are heard as one of each.
        assert.equal(crowd.played.length, alone.played.length);
        assert.ok(crowd.played[0].volume < alone.played[0].volume);
    });

    it('makes no sound for what was over before it began', () => {
        const { light, played, run } = setUp();
        light(1, { startAt: 1.5 });
        run(1);
        assert.deepEqual(played, []);
    });
});
