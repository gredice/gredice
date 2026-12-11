import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdventRefreshAt } from './adventCalendarPeriod';

const campaign = {
    startsAt: '2026-11-30T23:00:00.000Z',
    endsAt: '2026-12-25T23:00:00.000Z',
};

test('schedules discovery only at the server campaign start', () => {
    assert.equal(
        getAdventRefreshAt(
            {
                ...campaign,
                status: 'upcoming',
                serverTime: '2026-11-30T12:00:00.000Z',
                nextOpensAt: campaign.startsAt,
            },
            1_000,
        ),
        1_000 + 11 * 60 * 60 * 1000,
    );
});

test('refreshes day availability at campaign-zone midnight using the server clock', () => {
    assert.equal(
        getAdventRefreshAt(
            {
                ...campaign,
                status: 'active',
                serverTime: '2026-12-05T22:59:50.000Z',
                nextOpensAt: '2026-12-05T23:00:00.000Z',
            },
            1_000,
        ),
        11_000,
    );
});

test('refreshes when a door expires during the final grace period', () => {
    assert.equal(
        getAdventRefreshAt(
            {
                ...campaign,
                status: 'active',
                serverTime: '2026-12-24T22:59:50.000Z',
                nextOpensAt: null,
            },
            1_000,
            [
                { closesAt: '2026-12-23T23:00:00.000Z' },
                { closesAt: '2026-12-24T23:00:00.000Z' },
                { closesAt: campaign.endsAt },
            ],
        ),
        11_000,
    );
});

test('refreshes once at campaign close and ignores absent, closed, and expired boundaries', () => {
    const finalDay = {
        ...campaign,
        nextOpensAt: null,
        serverTime: '2026-12-25T22:59:50.000Z',
    };
    assert.equal(
        getAdventRefreshAt({ ...finalDay, status: 'active' }, 1_000),
        11_000,
    );
    assert.equal(
        getAdventRefreshAt({ ...finalDay, status: 'closed' }, 1_000),
        null,
    );
    assert.equal(getAdventRefreshAt(null, 0), null);
    assert.equal(
        getAdventRefreshAt(
            { ...finalDay, status: 'active', serverTime: campaign.endsAt },
            1_000,
        ),
        null,
    );
});
