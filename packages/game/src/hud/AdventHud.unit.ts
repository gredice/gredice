import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdventRefreshInterval } from './adventCalendarPeriod';

const campaign = {
    startsAt: '2026-11-30T23:00:00.000Z',
    endsAt: '2026-12-25T23:00:00.000Z',
};

test('refreshes discovery at the server campaign start', () => {
    assert.equal(
        getAdventRefreshInterval(
            {
                ...campaign,
                status: 'upcoming',
                serverTime: '2026-11-30T22:59:50.000Z',
                nextOpensAt: campaign.startsAt,
            },
            1_000,
            2_500,
        ),
        8_500,
    );
});

test('refreshes day availability at campaign-zone midnight', () => {
    assert.equal(
        getAdventRefreshInterval(
            {
                ...campaign,
                status: 'active',
                serverTime: '2026-12-05T22:59:50.000Z',
                nextOpensAt: '2026-12-05T23:00:00.000Z',
            },
            1_000,
            1_000,
        ),
        10_000,
    );
});

test('refreshes at campaign close even when there is no next day', () => {
    assert.equal(
        getAdventRefreshInterval(
            {
                ...campaign,
                status: 'active',
                serverTime: '2026-12-25T22:59:50.000Z',
                nextOpensAt: null,
            },
            1_000,
            21_000,
        ),
        1_000,
    );
    assert.equal(getAdventRefreshInterval(null, 0, 0), 300_000);
});
