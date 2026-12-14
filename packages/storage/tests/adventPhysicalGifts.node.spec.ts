import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    AccountDeletionRequiresReviewError,
    adventGiftSurveyRecipients,
    createEvent,
    createSurveyDefinition,
    createSurveySend,
    deleteAdventPhysicalGiftSurveyData,
    fenceAccountShoppingCartsForDeletion,
    getAdventGiftSurveyReplies,
    getAdventPhysicalGifts,
    knownEvents,
    markAdventPhysicalGiftFulfilled,
    publishSurveyVersion,
    submitSurveyResponse,
} from '../src';
import {
    advent2026CalendarId,
    advent2026EndsAt,
    advent2026SurveyContextKey,
    advent2026SurveyKey,
} from '../src/adventPhysicalGiftSurveyContract';
import { accounts, accountUsers, users } from '../src/schema';
import { storage } from '../src/storage';
import { createTestDb } from './testDb';

test('one Advent physical gift can be fulfilled, only after it is earned', async () => {
    createTestDb();
    const accountId = randomUUID();
    const calendarId = `test-${randomUUID()}`;
    const staffId = randomUUID();
    await storage().insert(accounts).values({ id: accountId });

    assert.equal(
        await markAdventPhysicalGiftFulfilled(accountId, calendarId, staffId),
        false,
    );
    await createEvent(
        knownEvents.occasions.adventCampaignPhysicalGiftEarnedV1(accountId, {
            calendarId,
            year: 2026,
        }),
    );
    await assert.rejects(
        () => fenceAccountShoppingCartsForDeletion(accountId),
        AccountDeletionRequiresReviewError,
    );
    const [earned] = await getAdventPhysicalGifts(calendarId);
    assert.equal(earned?.accountId, accountId);
    assert.equal(earned?.fulfilledAt, null);
    assert.equal(
        await markAdventPhysicalGiftFulfilled(
            accountId,
            'calendar-2025',
            staffId,
        ),
        false,
    );

    assert.deepEqual(
        await Promise.all([
            markAdventPhysicalGiftFulfilled(accountId, calendarId, staffId),
            markAdventPhysicalGiftFulfilled(accountId, calendarId, staffId),
        ]),
        [true, true],
    );
    const gifts = await getAdventPhysicalGifts(calendarId);
    assert.equal(gifts.length, 1);
    assert.ok(gifts[0]?.fulfilledAt instanceof Date);
    assert.equal(await fenceAccountShoppingCartsForDeletion(accountId), true);
});

test('Advent survey sends only after closing to earned accounts and removes fulfillment answers after delivery', async (t) => {
    createTestDb();
    const earnedAccountId = randomUUID();
    const otherAccountId = randomUUID();
    const userId = randomUUID();
    await storage()
        .insert(accounts)
        .values([{ id: earnedAccountId }, { id: otherAccountId }]);
    await storage()
        .insert(users)
        .values({
            id: userId,
            role: 'user',
            userName: `${userId}@example.test`,
        });
    await storage().insert(accountUsers).values({
        accountId: earnedAccountId,
        userId,
    });
    const { surveyId, versionId } = await createSurveyDefinition({
        key: advent2026SurveyKey,
        title: 'Advent gift',
        questions: [
            {
                key: 'fulfillment',
                title: 'Delivery information',
                type: 'long_text',
                required: true,
                settings: { type: 'long_text' },
            },
        ],
    });
    await publishSurveyVersion({ surveyId, versionId });
    const send = () =>
        createSurveySend({
            name: 'Advent gift',
            versionId,
            contextKey: advent2026SurveyContextKey,
            channelPolicy: { email: false, inApp: true },
            expiresAt: new Date(advent2026EndsAt - 1),
            scheduledAt: new Date(advent2026EndsAt + 60_000),
            audience: {
                type: 'explicit',
                recipients: [{ accountId: otherAccountId }],
            },
        });

    const lastEligibleInstant = Date.parse('2026-12-25T23:59:59.999+01:00');
    const firstSurveyInstant = Date.parse('2026-12-26T00:00:00+01:00');
    t.mock.timers.enable({ apis: ['Date'], now: lastEligibleInstant });
    await assert.rejects(send, /nakon završetka/);
    // A gift earned during the last instant of grace must be in the audience.
    await createEvent(
        knownEvents.occasions.adventCampaignPhysicalGiftEarnedV1(
            earnedAccountId,
            {
                calendarId: advent2026CalendarId,
                year: 2026,
            },
        ),
    );
    t.mock.timers.setTime(firstSurveyInstant);
    assert.deepEqual(await adventGiftSurveyRecipients(), [
        { accountId: earnedAccountId },
    ]);
    const first = await send();
    assert.deepEqual(await adventGiftSurveyRecipients(), []);
    const assigned = first.assignments[0]?.assignment;
    assert.ok(assigned);
    assert.equal(first.createdCount, 1);
    assert.equal(first.send.status, 'draft');
    assert.equal(first.send.sentAt, null);
    assert.equal(first.send.scheduledAt, null);
    assert.equal(assigned.accountId, earnedAccountId);
    assert.equal(assigned.expiresAt, null);
    const retry = await send();
    assert.equal(retry.createdCount, 0);
    assert.equal(retry.assignments[0]?.assignment.id, assigned.id);

    const response = await submitSurveyResponse({
        accountId: earnedAccountId,
        userId,
        assignmentId: assigned.id,
        answers: [
            { questionKey: 'fulfillment', value: 'Example delivery address' },
        ],
    });
    assert.equal(response.ok, true);
    const [reply] = await getAdventGiftSurveyReplies();
    assert.equal(reply.accountId, earnedAccountId);
    assert.equal(reply.method, null);
    await markAdventPhysicalGiftFulfilled(
        earnedAccountId,
        advent2026CalendarId,
        userId,
    );
    assert.equal(
        await storage().query.surveyResponses.findFirst({
            where: (rows, { eq }) => eq(rows.assignmentId, assigned.id),
        }),
        undefined,
    );
    await storage().transaction((tx) =>
        deleteAdventPhysicalGiftSurveyData(earnedAccountId, tx),
    );
    const sendRecord = await storage().query.surveySends.findFirst({
        where: (rows, { eq }) => eq(rows.id, first.send.id),
    });
    assert.deepEqual(sendRecord?.audience, {
        type: 'explicit',
        recipients: [],
    });
});
