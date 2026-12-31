import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    createFireworkShow,
    fireworkFinaleAt,
    fireworkShowSeconds,
    getFireworkEnd,
    getFireworkSoundCues,
} from './fireworkShow';

const shells = createFireworkShow();

test('everything has its place within the two minutes', () => {
    assert.equal(fireworkShowSeconds, 120);
    assert.equal(new Set(shells.map(({ id }) => id)).size, shells.length);
    for (const shell of shells) {
        assert.ok(shell.burstAt - shell.launchSeconds >= 0, `${shell.id}`);
        assert.ok(getFireworkEnd(shell) <= fireworkShowSeconds, `${shell.id}`);
    }
});

test('is the same show every time', () => {
    assert.deepEqual(createFireworkShow(), shells);
});

test('never leaves the sky empty for long', () => {
    let last = 0;
    for (const { burstAt } of shells) {
        assert.ok(burstAt - last <= 3.6, `nothing between ${last}–${burstAt}`);
        last = burstAt;
    }
});

test('shows many kinds and all the pictures', () => {
    assert.ok(new Set(shells.map(({ kind }) => kind)).size >= 12);
    assert.deepEqual(
        shells.flatMap(({ shape }) => shape ?? []),
        ['heart', 'carrot', 'tomato', 'leaf', 'sunflower', 'year'],
    );
});

test('the finale is the largest and the loudest, straight ahead', () => {
    const finale = shells.find(({ burstAt }) => burstAt === fireworkFinaleAt);
    assert.ok(finale);
    assert.equal(finale.azimuth, 0);
    for (const shell of shells) {
        if (shell === finale) continue;
        assert.ok(shell.size < finale.size);
        assert.ok(shell.power < finale.power);
    }
    const inWindow = (from: number, to: number) =>
        shells.filter(({ burstAt }) => burstAt >= from && burstAt < to).length;
    for (let from = 0; from + 20 <= 98; from += 2) {
        assert.ok(inWindow(98, 118) > inWindow(from, from + 20));
    }
});

test('sound cues come in order, with one finale', () => {
    const cues = getFireworkSoundCues(shells);
    for (const [index, cue] of cues.entries()) {
        assert.ok(cue.at >= 0 && cue.at <= fireworkShowSeconds);
        assert.ok(cue.volume > 0 && cue.volume <= 1);
        assert.ok(cue.at >= (cues[index - 1]?.at ?? 0));
    }
    assert.equal(cues.filter(({ sound }) => sound === 'finale').length, 1);
});
