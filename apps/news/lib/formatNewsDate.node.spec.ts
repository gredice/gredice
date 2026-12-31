import assert from 'node:assert/strict';
import { it } from 'node:test';
import { formatNewsDate } from './formatNewsDate.ts';

process.env.TZ = 'UTC';

it('shows the Zagreb day of a publication from a server in UTC', () => {
    // 00:00 in Zagreb is still the day before in UTC.
    assert.equal(
        formatNewsDate('2026-12-27T23:00:00.000Z'),
        '28. prosinca 2026.',
    );
    assert.equal(
        formatNewsDate('2026-12-31T23:00:00.000Z'),
        '01. siječnja 2027.',
    );
    assert.equal(
        formatNewsDate(new Date('2026-06-30T22:00:00.000Z')),
        '01. srpnja 2026.',
    );
    // The last minute of the same days.
    assert.equal(
        formatNewsDate('2026-12-28T22:59:00.000Z'),
        '28. prosinca 2026.',
    );
    assert.equal(
        formatNewsDate('2026-07-01T21:59:00.000Z'),
        '01. srpnja 2026.',
    );
    assert.equal(formatNewsDate(null), null);
});
