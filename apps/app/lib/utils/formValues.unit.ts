import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    formInstant,
    formOptionalText,
    formTaskDate,
    formText,
    parseInstant,
} from './formValues';

function form(value: string) {
    const data = new FormData();
    data.set('field', value);
    return data;
}

test('an emptied optional field is null, so the saved value is removed', () => {
    assert.equal(formOptionalText(form('  '), 'field'), null);
    assert.equal(formOptionalText(new FormData(), 'field'), null);
    assert.equal(formOptionalText(form(' Vrt '), 'field'), 'Vrt');
    assert.equal(formText(form(' Vrt '), 'field'), ' Vrt ');
    assert.equal(formText(new FormData(), 'field'), '');
});

test('only an exact moment with a time zone is accepted', () => {
    assert.equal(
        parseInstant('2026-12-28T07:00:00.000Z')?.toISOString(),
        '2026-12-28T07:00:00.000Z',
    );
    assert.equal(
        parseInstant('2026-12-28T08:00+01:00')?.toISOString(),
        '2026-12-28T07:00:00.000Z',
    );
    for (const refused of [
        '2026-12-28T08:00',
        // One digit too many, as Chrome and as Safari send it.
        '20266-12-28T08:00',
        '+020266-12-28T07:00:00.000Z',
        '2026-12-28',
        '2026-02-31T08:00:00Z',
        '2026-13-01T08:00:00Z',
        'sutra',
        '',
        null,
        undefined,
        new Date(),
    ]) {
        assert.equal(parseInstant(refused), null, String(refused));
    }
});

test('a time field without a zone is refused with a way forward', () => {
    assert.equal(formInstant(form(''), 'field', 'Početak'), null);
    assert.equal(
        formInstant(
            form('2026-12-28T07:00:00Z'),
            'field',
            'Početak',
        )?.getTime(),
        Date.UTC(2026, 11, 28, 7),
    );
    assert.throws(
        () => formInstant(form('2026-12-28T08:00'), 'field', 'Početak'),
        /Početak: vrijeme nije ispravno\. Osvježi stranicu/,
    );
});

test('a task planned for midnight in Zagreb is planned for that whole day', () => {
    const planned = (value: string) =>
        formTaskDate(form(value), 'field', 'Planirani datum')?.toISOString();

    // 28 December and 28 July, both at 00:00 on the Zagreb clock.
    assert.equal(planned('2026-12-27T23:00:00Z'), '2026-12-28T00:00:00.000Z');
    assert.equal(planned('2026-07-27T22:00:00Z'), '2026-07-28T00:00:00.000Z');
    // The nights the clock changes start at midnight too.
    assert.equal(planned('2027-03-27T23:00:00Z'), '2027-03-28T00:00:00.000Z');
    assert.equal(planned('2026-10-24T22:00:00Z'), '2026-10-25T00:00:00.000Z');

    // Every other time is kept, also one minute later and midnight UTC.
    for (const kept of [
        '2026-12-27T23:01:00.000Z',
        '2026-12-28T07:00:00.000Z',
        '2026-12-28T00:00:00.000Z',
        '2026-07-27T23:00:00.000Z',
    ]) {
        assert.equal(planned(kept), kept);
    }
    assert.equal(planned(''), undefined);
    assert.throws(() => planned('2026-12-28T00:00'), /Planirani datum/);
});
