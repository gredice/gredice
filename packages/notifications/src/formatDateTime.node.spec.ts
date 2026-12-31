import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDateTime } from './formatDateTime';

process.env.TZ = 'UTC';

test('times are written on the Zagreb clock', () => {
    assert.equal(
        formatDateTime('2026-12-28T07:00:00.000Z'),
        '28. pro 2026. 08:00',
    );
    assert.equal(
        formatDateTime(new Date('2026-07-28T06:30:00.000Z')),
        '28. srp 2026. 08:30',
    );
});

test('a day without a time stays without one', () => {
    assert.equal(formatDateTime('2026-12-28'), '28. pro 2026.');
    assert.equal(formatDateTime('2026-07-28T00:00:00.000Z'), '28. srp 2026.');
});

test('a missing or wrong date gives no text', () => {
    assert.equal(formatDateTime(null), undefined);
    assert.equal(formatDateTime(''), undefined);
    assert.equal(formatDateTime('sutra'), undefined);
});
