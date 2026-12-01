import assert from 'node:assert/strict';
import test from 'node:test';
import {
    type AdventReceipt,
    AdventRequestError,
    adventCalendarQuery,
    openAdventDayWithRecovery,
} from './adventCampaignRequests';

const receipt: AdventReceipt = {
    campaignId: 'calendar-2026',
    day: 1,
    openedAt: '2026-12-01T10:00:00.000Z',
    rewards: [{ kind: 'sunflowers', amount: 10 }],
};

const grant = { receipt, finalReward: { status: 'eligible' as const } };

test('returns the saved Advent receipt if the grant response is lost', async () => {
    const calls: string[] = [];
    const opened = await openAdventDayWithRecovery(
        async () => {
            calls.push('post');
            throw new TypeError('network disconnected');
        },
        async () => {
            calls.push('history');
            return grant;
        },
    );

    assert.deepEqual(opened, grant);
    assert.deepEqual(calls, ['post', 'history']);
});

test('preserves uncertainty if fresh history does not confirm the grant', async () => {
    const failure = new AdventRequestError(503);
    await assert.rejects(
        openAdventDayWithRecovery(
            async () => {
                throw failure;
            },
            async () => null,
        ),
        (error) => error === failure,
    );
});

test('does not recover a definitive account mismatch as a success', async () => {
    const failure = new AdventRequestError(409, 'ADVENT_ACCOUNT_CHANGED');
    let read = false;
    await assert.rejects(
        openAdventDayWithRecovery(
            async () => {
                throw failure;
            },
            async () => {
                read = true;
                return grant;
            },
        ),
        (error) => error === failure,
    );
    assert.equal(read, false);
});

test('scopes Advent history by campaign, account and user', () => {
    const scope = {
        accountId: 'account-a',
        userId: 'user-a',
        campaignId: 'calendar-2026',
    };
    const initial = adventCalendarQuery(scope).queryKey;
    assert.notDeepEqual(
        initial,
        adventCalendarQuery({ ...scope, accountId: 'account-b' }).queryKey,
    );
    assert.notDeepEqual(
        initial,
        adventCalendarQuery({ ...scope, userId: 'user-b' }).queryKey,
    );
    assert.notDeepEqual(
        initial,
        adventCalendarQuery({ ...scope, campaignId: 'calendar-2027' }).queryKey,
    );
});
