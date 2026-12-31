import assert from 'node:assert/strict';
import test from 'node:test';
import { getNewYearRecapMembership } from './newYearRecapMembership';

function membership(memberSince: string, now: string) {
    const result = getNewYearRecapMembership(memberSince, new Date(now), 2026);
    assert.ok(result);
    return {
        ...result,
        sentence: result.sentence.replaceAll('\u00a0', ' '),
        card: result.card.replaceAll('\u00a0', ' '),
    };
}

const newYearsEve = '2026-12-31T20:30:00+01:00';

test('counts days, then months, then years and months', () => {
    const cases: [string, string, string][] = [
        ['2026-12-30T12:00:00+01:00', '1 dan', '1 dan'],
        ['2026-12-29T12:00:00+01:00', '2 dana', '2 dana'],
        ['2026-12-10T12:00:00+01:00', '21 dan', '21 dan'],
        ['2026-12-01T12:00:00+01:00', '30 dana', '30 dana'],
        ['2026-11-30T12:00:00+01:00', '1 mjesec', '1 mjesec'],
        ['2026-10-15T12:00:00+02:00', '2 mjeseca', '2 mjeseca'],
        ['2026-07-31T12:00:00+02:00', '5 mjeseci', '5 mjeseci'],
        ['2026-01-20T12:00:00+01:00', '11 mjeseci', '11 mjeseci'],
        ['2025-12-31T12:00:00+01:00', '1 godinu', '1 godina'],
        [
            '2025-09-14T12:00:00+02:00',
            '1 godinu i 3 mjeseca',
            '1 godina i 3 mjeseca',
        ],
        [
            '2024-11-30T12:00:00+01:00',
            '2 godine i 1 mjesec',
            '2 godine i 1 mjesec',
        ],
        ['2021-12-31T12:00:00+01:00', '5 godina', '5 godina'],
    ];
    for (const [since, sentence, card] of cases) {
        const result = membership(since, newYearsEve);
        assert.equal(result.sentence, `S Gredicama si ${sentence}`, since);
        assert.equal(result.card, `${card} s Gredicama`, since);
    }
});

test('the calendar day is the one in Zagreb', () => {
    // 23:30 UTC on 30 December is already the 31st in Zagreb.
    assert.equal(
        membership('2026-12-30T23:30:00Z', newYearsEve).sentence,
        'Od danas si dio Gredica',
    );
    assert.equal(
        membership('2026-12-30T22:59:59Z', newYearsEve).sentence,
        'S Gredicama si 1 dan',
    );
    // Half an hour on either side of midnight is a new day.
    assert.equal(
        membership('2026-12-31T22:50:00Z', '2026-12-31T23:10:00Z').sentence,
        'S Gredicama si 1 dan',
    );
    // Midnight in summer is two hours before midnight UTC.
    assert.equal(
        membership('2026-07-30T22:00:00Z', newYearsEve).sentence,
        'S Gredicama si 5 mjeseci',
    );
});

test('the year someone joined follows Zagreb too', () => {
    assert.equal(
        membership('2025-12-31T22:59:59Z', newYearsEve).joined,
        'before',
    );
    assert.equal(
        membership('2025-12-31T23:00:00Z', newYearsEve).joined,
        'during',
    );
    assert.equal(
        membership('2026-12-31T23:00:00Z', '2027-01-02T12:00:00Z').joined,
        'after',
    );
});

test('leap days and short months turn on their last day', () => {
    assert.equal(
        membership('2024-02-29T12:00:00Z', '2026-02-27T12:00:00Z').sentence,
        'S Gredicama si 1 godinu i 11 mjeseci',
    );
    assert.equal(
        membership('2024-02-29T12:00:00Z', '2026-02-28T12:00:00Z').sentence,
        'S Gredicama si 2 godine',
    );
    assert.equal(
        membership('2027-01-31T12:00:00Z', '2027-02-28T12:00:00Z').sentence,
        'S Gredicama si 1 mjesec',
    );
    assert.equal(
        membership('2028-01-31T12:00:00Z', '2028-02-28T12:00:00Z').sentence,
        'S Gredicama si 28 dana',
    );
});

test('a clock behind the server still reads as the first day', () => {
    const result = membership('2026-12-31T20:00:00Z', '2026-12-30T20:00:00Z');
    assert.equal(result.sentence, 'Od danas si dio Gredica');
    assert.equal(result.card, 'Prvi dan s Gredicama');
});

test('an unreadable date is left out', () => {
    assert.equal(
        getNewYearRecapMembership('', new Date(newYearsEve), 2026),
        null,
    );
    assert.equal(
        getNewYearRecapMembership('nije datum', new Date(newYearsEve), 2026),
        null,
    );
});
