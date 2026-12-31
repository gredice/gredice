import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getNewYearCelebrationChangeDelay,
    getNewYearCelebrationPhase,
    newYearCelebration,
} from './index';

function zagrebClock(value: string) {
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'short',
        timeStyle: 'medium',
        timeZone: newYearCelebration.timeZone,
    }).format(new Date(value));
}

test('opens at 20:00 in Zagreb on New Year’s Eve for three nights', () => {
    assert.equal(
        zagrebClock(newYearCelebration.startsAt),
        '31/12/2026, 20:00:00',
    );
    assert.equal(
        zagrebClock(newYearCelebration.endsAt),
        '03/01/2027, 20:00:00',
    );
});

test('switches phase exactly at both ends', () => {
    const start = Date.parse(newYearCelebration.startsAt);
    const end = Date.parse(newYearCelebration.endsAt);

    assert.equal(getNewYearCelebrationPhase(start - 1), 'upcoming');
    assert.equal(getNewYearCelebrationPhase(start), 'open');
    assert.equal(getNewYearCelebrationPhase(new Date(end - 1)), 'open');
    assert.equal(getNewYearCelebrationPhase(end), 'closed');
});

test('tells an open tab when to look again', () => {
    const start = Date.parse(newYearCelebration.startsAt);
    const end = Date.parse(newYearCelebration.endsAt);

    assert.equal(getNewYearCelebrationChangeDelay(start - 5_000), 5_000);
    assert.equal(getNewYearCelebrationChangeDelay(start), end - start);
    assert.equal(getNewYearCelebrationChangeDelay(end), null);
});
