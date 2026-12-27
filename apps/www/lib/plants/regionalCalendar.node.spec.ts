import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getCalendarRangePosition,
    getCalendarRangeSegments,
} from '../../app/biljke/calendarRangePosition';
import {
    calendarActivityName,
    calendarRows,
    formatCalendarPeriod,
} from './regionalCalendar';

test('text retains fractional months, separate windows and the turn of the year', () => {
    assert.equal(
        formatCalendarPeriod([
            { start: 10, end: 1 },
            { start: '8.5', end: '9.9' },
            { start: 8.5, end: 9.9 },
        ]),
        'sredina kolovoza – kraj rujna, listopad – siječanj',
    );
    assert.equal(formatCalendarPeriod([{ start: 3, end: 3 }]), 'ožujak');
    assert.equal(formatCalendarPeriod(undefined), '');
});

test('out-of-year or incomplete ranges never turn into invented months', () => {
    for (const range of [
        { start: '0', end: 4 },
        { start: 1, end: 13 },
        { start: '3oops', end: '4' },
        { start: 2 },
        { start: '', end: 4 },
    ]) {
        assert.equal(formatCalendarPeriod([range]), '');
        assert.deepEqual(getCalendarRangeSegments([range]), []);
        assert.equal(getCalendarRangePosition([range], 2), null);
    }
});

test('garlic uses the existing sowing window for cloves', () => {
    assert.equal(calendarActivityName('Češnjak', 'sowing'), 'Sadnja češnjeva');
    assert.equal(calendarActivityName('Češnjak', 'harvest'), 'Berba');
    assert.equal(calendarActivityName('Salata', 'sowing'), 'Izravna sjetva');
});

test('individual and archive rows use the same accessible name and valid periods', () => {
    const calendar = {
        sowing: [
            { start: 10, end: 12 },
            { start: 2, end: 4 },
        ],
        planting: [{ start: 0, end: 4 }],
        harvest: [],
    };
    const detail = calendarRows('Češnjak', calendar).filter(
        (row) => row.period,
    );
    assert.deepEqual(detail, calendarRows('Češnjak', calendar, ['sowing']));
    assert.equal(detail[0]?.shortName, 'Sadnja češnjeva');
    assert.equal(
        detail[0]?.description,
        'Sadnja češnjeva · veljača – travanj, listopad – prosinac',
    );
    assert.equal(
        calendarRows('Češnjak', undefined).some((row) => row.period),
        false,
    );
    assert.equal(
        calendarRows('Salata', calendar, ['sowing'])[0]?.shortName,
        'Sijanje vani',
    );
});
