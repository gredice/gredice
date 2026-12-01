import assert from 'node:assert/strict';
import test from 'node:test';
import type {
    AdventCalendar,
    AdventReceipt,
} from '../hooks/adventCampaignRequests';
import {
    getAdventDecorationProgress,
    getAdventGiftHistory,
} from './adventGiftHistory';

const campaignId = 'calendar-2026';
const openedAt = '2026-12-01T10:00:00Z';
const award = { kind: 'sunflowers', amount: 40 } as const;
function receipt(day: number, id = campaignId): AdventReceipt {
    return { campaignId: id, day, openedAt, rewards: [award] };
}

test('gift history contains only confirmed openings from the current campaign', () => {
    const calendar: AdventCalendar = {
        accountId: 'account',
        campaign: {
            id: campaignId,
            year: 2026,
            status: 'active',
            today: 2,
            timeZone: 'Europe/Zagreb',
            rulesUrl:
                'https://gredice.com/legalno/natjecaji/adventski-kalendar-2026',
            privacyUrl:
                'https://gredice.com/legalno/natjecaji/adventski-kalendar-2026#privatnost',
            startsAt: openedAt,
            endsAt: openedAt,
            serverTime: openedAt,
            nextOpensAt: null,
        },
        finalReward: { status: 'eligible' },
        openedCount: 2,
        days: [
            {
                day: 1,
                opensAt: openedAt,
                closesAt: openedAt,
                status: 'opened',
                receipt: receipt(1),
            },
            {
                day: 2,
                opensAt: openedAt,
                closesAt: openedAt,
                status: 'available',
                receipt: receipt(2),
            },
            {
                day: 3,
                opensAt: openedAt,
                closesAt: openedAt,
                status: 'opened',
                receipt: receipt(3, 'calendar-2025'),
            },
            {
                day: 4,
                opensAt: openedAt,
                closesAt: openedAt,
                status: 'future',
                receipt: null,
            },
        ],
    };
    assert.deepEqual(getAdventGiftHistory(calendar), [receipt(1)]);
});

test('tree progress preserves historical decorations and unlocks the star by day 24', () => {
    const historical = { openedCount: 8, days: [{ day: 24, opened: true }] };
    assert.deepEqual(getAdventDecorationProgress([receipt(1)], historical), {
        openDays: 8,
        showStar: true,
    });
    assert.deepEqual(
        getAdventDecorationProgress([receipt(1), receipt(1), receipt(24)]),
        { openDays: 2, showStar: true },
    );
    assert.deepEqual(getAdventDecorationProgress([], undefined, 101), {
        openDays: 24,
        showStar: false,
    });
});
