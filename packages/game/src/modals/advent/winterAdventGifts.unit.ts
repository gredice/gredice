import assert from 'node:assert/strict';
import test from 'node:test';
import { getWinterAdventGift } from './winterAdventGifts';

const days = Array.from({ length: 24 }, (_, index) => index + 1);

test('the gold gift is kept for the last door', () => {
    assert.deepEqual(getWinterAdventGift(24), { box: 'gold-red', tint: 0 });
    for (const day of days.slice(0, -1)) {
        assert.notEqual(getWinterAdventGift(day).box, 'gold-red');
    }
});

test('neighbouring doors never show the same box on either board', () => {
    for (const columns of [6, 4]) {
        for (const day of days) {
            const { box } = getWinterAdventGift(day);
            const sameRow = day % columns !== 0 && day < 24;
            if (sameRow) {
                assert.notEqual(
                    getWinterAdventGift(day + 1).box,
                    box,
                    `days ${day} and ${day + 1} in ${columns} columns`,
                );
            }
            if (day + columns <= 24) {
                assert.notEqual(
                    getWinterAdventGift(day + columns).box,
                    box,
                    `days ${day} and ${day + columns} in ${columns} columns`,
                );
            }
        }
    }
});

test('no look repeats more than twice', () => {
    const looks = new Map<string, number>();
    for (const day of days) {
        const { box, tint } = getWinterAdventGift(day);
        const look = `${box}:${tint}`;
        looks.set(look, (looks.get(look) ?? 0) + 1);
    }
    assert.ok(Math.max(...looks.values()) <= 2);
});
