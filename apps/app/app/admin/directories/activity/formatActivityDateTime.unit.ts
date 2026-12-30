import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatActivityDateTime } from './formatActivityDateTime.ts';

// The server that draws the page runs in UTC.
process.env.TZ = 'UTC';

test('activity times are shown in Croatian time, not in the time of the server', () => {
    assert.equal(
        formatActivityDateTime(new Date('2026-07-14T22:30:00Z')),
        '15. srp 2026. 00:30',
    );
    assert.equal(
        formatActivityDateTime(new Date('2026-12-14T08:05:00Z')),
        '14. pro 2026. 09:05',
    );
});
