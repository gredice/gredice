import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateTimeLocalToInstant, toDateTimeLocalValue } from './dateTimeLocal';

process.env.TZ = 'Europe/Zagreb';

test('shows a moment on the clock of this device', () => {
    assert.equal(
        toDateTimeLocalValue('2026-12-28T07:00:42.123Z'),
        '2026-12-28T08:00',
    );
    assert.equal(
        toDateTimeLocalValue(new Date('2026-07-01T22:30:00Z')),
        '2026-07-02T00:30',
    );
    assert.equal(toDateTimeLocalValue(null), '');
    assert.equal(toDateTimeLocalValue('nije datum'), '');
});

test('turns typed text into the exact moment in winter and summer', () => {
    assert.equal(
        dateTimeLocalToInstant('2026-12-28T08:00'),
        '2026-12-28T07:00:00.000Z',
    );
    assert.equal(
        dateTimeLocalToInstant('2026-07-01T08:00'),
        '2026-07-01T06:00:00.000Z',
    );
    assert.equal(dateTimeLocalToInstant(''), '');
});

test('text that is no moment stays as typed', () => {
    for (const text of ['20266-12-28T08:00', 'sutra']) {
        assert.equal(dateTimeLocalToInstant(text), text);
    }
});
