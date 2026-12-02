import assert from 'node:assert/strict';
import test from 'node:test';
import {
    formatAdventSimulationInputValue,
    getAdventSimulationCalendar,
    getAdventSimulationDate,
    getAdventSimulationReceipt,
    parseAdventSimulationInputValue,
} from './adventDateSimulation';

const flags = {
    enableDebugHudFlag: true,
    enableAdventCalendarDateSimulationFlag: true,
};

test('requires both debug flags and a valid frozen scene clock', () => {
    const frozen = new Date('2026-12-12T12:00:00+01:00');

    assert.equal(getAdventSimulationDate({}, frozen), null);
    assert.equal(
        getAdventSimulationDate({ enableDebugHudFlag: true }, frozen),
        null,
    );
    assert.equal(
        getAdventSimulationDate(
            { enableAdventCalendarDateSimulationFlag: true },
            frozen,
        ),
        null,
    );
    assert.equal(getAdventSimulationDate(flags, new Date('invalid')), null);
    assert.equal(getAdventSimulationDate(flags, frozen), frozen);
    assert.equal(getAdventSimulationDate(flags, null), null);
});

test('starts and ends precisely at Zagreb midnight and stays closed across the new year', () => {
    const before = getAdventSimulationCalendar(
        new Date('2026-11-30T22:59:59.999Z'),
        [],
    );
    assert.equal(before.source, 'simulation');
    assert.equal(before.days.length, 24);
    assert.equal(before.campaign.status, 'upcoming');
    assert.equal(before.campaign.today, null);
    assert.equal(before.campaign.nextOpensAt, '2026-11-30T23:00:00.000Z');
    assert.ok(before.days.every(({ status }) => status === 'future'));

    const first = getAdventSimulationCalendar(
        new Date('2026-11-30T23:00:00.000Z'),
        [],
    );
    assert.equal(first.campaign.status, 'active');
    assert.equal(first.campaign.today, 1);
    assert.equal(first.days[0]?.status, 'available');
    assert.equal(first.campaign.nextOpensAt, '2026-12-01T23:00:00.000Z');

    const last = getAdventSimulationCalendar(
        new Date('2026-12-24T22:59:59.999Z'),
        [],
    );
    assert.equal(last.campaign.today, 24);
    assert.equal(last.days[22]?.status, 'available');
    assert.equal(last.days[23]?.status, 'available');
    assert.equal(last.campaign.nextOpensAt, null);

    const grace = getAdventSimulationCalendar(
        new Date('2026-12-24T23:00:00.000Z'),
        [],
    );
    assert.equal(grace.campaign.status, 'active');
    assert.equal(grace.campaign.today, null);
    assert.equal(grace.days[22]?.status, 'missed');
    assert.equal(grace.days[23]?.status, 'available');

    for (const date of [
        '2026-12-25T23:00:00.000Z',
        '2026-12-31T23:00:00.000Z',
        '2027-12-01T10:00:00.000Z',
    ]) {
        const closed = getAdventSimulationCalendar(new Date(date), []);
        assert.equal(closed.campaign.status, 'closed');
        assert.equal(closed.campaign.today, null);
        assert.ok(closed.days.every(({ status }) => status === 'missed'));
    }
});

test('keeps fake openings replayable through a light change and hidden when rewound to a prior day', () => {
    const daytime = getAdventSimulationCalendar(
        new Date('2026-12-12T12:00:00+01:00'),
        [],
    );
    assert.equal(daytime.campaign.today, 12);
    assert.equal(getAdventSimulationReceipt(daytime, 10), null);
    assert.equal(getAdventSimulationReceipt(daytime, 11)?.day, 11);
    assert.equal(getAdventSimulationReceipt(daytime, 13), null);
    assert.equal(getAdventSimulationReceipt(daytime, 0), null);

    const opened = getAdventSimulationReceipt(daytime, 12);
    assert.ok(opened);
    assert.equal(opened.campaignId, daytime.campaign.id);
    assert.equal(opened.openedAt, '2026-12-12T11:00:00.000Z');
    assert.deepEqual(opened.rewards, [{ kind: 'sunflowers', amount: 120 }]);

    const nighttime = getAdventSimulationCalendar(
        new Date('2026-12-12T22:00:00+01:00'),
        [opened],
    );
    assert.equal(nighttime.campaign.today, 12);
    assert.equal(nighttime.days[11]?.status, 'opened');
    assert.equal(nighttime.openedCount, 1);
    assert.equal(getAdventSimulationReceipt(nighttime, 12), opened);

    const rewind = getAdventSimulationCalendar(
        new Date('2026-12-11T22:00:00+01:00'),
        [opened],
    );
    assert.equal(rewind.days[11]?.status, 'future');
    assert.equal(rewind.openedCount, 0);
    assert.equal(getAdventSimulationReceipt(rewind, 12), null);
    assert.equal(
        getAdventSimulationCalendar(new Date(nighttime.campaign.serverTime), [])
            .openedCount,
        0,
    );
});

test('matches explicit controls to the Zagreb clock and rejects invalid wall times', () => {
    for (const [input, iso] of [
        ['2026-12-01T00:00', '2026-11-30T23:00:00.000Z'],
        ['2026-12-24T23:59', '2026-12-24T22:59:00.000Z'],
        ['2027-01-01T00:00', '2026-12-31T23:00:00.000Z'],
        ['2026-06-03T22:00', '2026-06-03T20:00:00.000Z'],
        ['2026-10-25T02:30', '2026-10-25T00:30:00.000Z'],
    ]) {
        const date = parseAdventSimulationInputValue(input ?? '');
        assert.ok(date);
        assert.equal(date.toISOString(), iso);
        assert.equal(formatAdventSimulationInputValue(date), input);
    }

    for (const invalid of [
        '',
        '1.12.2026.',
        '2026-02-29T12:00',
        '2026-12-01T24:00',
        '2026-03-29T02:30',
        '2026-12-01T00:00Z',
    ])
        assert.equal(parseAdventSimulationInputValue(invalid), null);
});
