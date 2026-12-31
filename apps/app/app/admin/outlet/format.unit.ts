import assert from 'node:assert/strict';
import { test } from 'node:test';

// The formatters take their zone when the module loads, so set it first.
process.env.TZ = 'UTC';
const { formatDate, formatDateTime } = await import('./format');

test('a server in UTC still shows the Zagreb clock and day', () => {
    assert.match(formatDateTime(new Date('2026-12-28T07:00:00Z')), /08:00/);
    assert.match(formatDateTime(new Date('2026-07-01T06:00:00Z')), /08:00/);
    assert.equal(
        formatDate(new Date('2026-12-27T23:30:00Z')),
        formatDate(new Date('2026-12-28T12:00:00Z')),
    );
});
