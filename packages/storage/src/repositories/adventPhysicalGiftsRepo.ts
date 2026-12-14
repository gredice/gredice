import { and, asc, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
    advent2026CalendarId,
    advent2026SurveyKey,
} from '../adventPhysicalGiftSurveyContract';
import { events } from '../schema/eventsSchema';
import {
    surveyAnswers,
    surveyAssignments,
    surveyResponses,
    surveySendDeliveries,
    surveySends,
    surveys,
} from '../schema/surveysSchema';
import { storage } from '../storage';
import {
    type AccountDeletionFenceTransaction,
    withAccountDeletionFenceTransaction,
} from './accountDeletionFenceRepo';
import { createEvent, knownEvents, knownEventTypes } from './events';

const fulfillment = alias(events, 'advent_physical_gift_fulfillment');

function selectPhysicalGifts(
    db: ReturnType<typeof storage> | AccountDeletionFenceTransaction,
    filter: SQL | undefined,
) {
    return db
        .select({
            accountId: events.aggregateId,
            earnedAt: events.createdAt,
            fulfilledAt: fulfillment.createdAt,
        })
        .from(events)
        .leftJoin(
            fulfillment,
            and(
                eq(fulfillment.aggregateId, events.aggregateId),
                eq(
                    fulfillment.type,
                    knownEventTypes.occasions
                        .adventCampaignPhysicalGiftFulfilled,
                ),
                sql`${fulfillment.data}->>'calendarId' = ${events.data}->>'calendarId'`,
            ),
        )
        .where(
            and(
                eq(
                    events.type,
                    knownEventTypes.occasions.adventCampaignPhysicalGiftEarned,
                ),
                filter,
            ),
        );
}

export async function getAdventPhysicalGifts(calendarId: string) {
    return selectPhysicalGifts(
        storage(),
        sql`${events.data}->>'calendarId' = ${calendarId}`,
    ).orderBy(asc(events.createdAt), asc(events.aggregateId));
}

export async function getAdventGiftSurveyReplies() {
    return storage()
        .select({
            accountId: surveyResponses.accountId,
            responseId: surveyResponses.id,
            surveyId: surveyResponses.surveyId,
            // Legacy fulfillment was free text and may contain an address.
            method: sql<
                string | null
            >`case when ${surveyAnswers.textValue} in ('Dostava u Hrvatskoj','Osobno preuzimanje') then ${surveyAnswers.textValue} end`,
        })
        .from(surveyResponses)
        .innerJoin(surveys, eq(surveys.id, surveyResponses.surveyId))
        .leftJoin(
            surveyAnswers,
            and(
                eq(surveyAnswers.responseId, surveyResponses.id),
                eq(surveyAnswers.questionKey, 'fulfillment'),
            ),
        )
        .where(eq(surveys.key, advent2026SurveyKey));
}

export async function hasPendingAdventPhysicalGift(
    accountId: string,
    db: AccountDeletionFenceTransaction,
    calendarId?: string,
) {
    const filter = and(
        eq(events.aggregateId, accountId),
        sql`${fulfillment.id} is null`,
        calendarId
            ? sql`${events.data}->>'calendarId' = ${calendarId}`
            : undefined,
    );
    const [pending] = await selectPhysicalGifts(db, filter).limit(1);
    return pending !== undefined;
}

export async function markAdventPhysicalGiftFulfilled(
    accountId: string,
    calendarId: string,
    fulfilledBy: string,
) {
    return withAccountDeletionFenceTransaction(accountId, async (db) => {
        const [gift] = await selectPhysicalGifts(
            db,
            sql`${events.aggregateId} = ${accountId} and ${events.data}->>'calendarId' = ${calendarId}`,
        ).limit(1);
        if (!gift) {
            return false;
        }
        if (!gift.fulfilledAt) {
            await createEvent(
                knownEvents.occasions.adventCampaignPhysicalGiftFulfilledV1(
                    accountId,
                    { calendarId, fulfilledBy },
                ),
                db,
            );
        }
        if (calendarId === advent2026CalendarId) {
            await db
                .update(surveyAssignments)
                .set({ status: 'canceled', canceledAt: new Date() })
                .where(
                    and(
                        eq(surveyAssignments.accountId, accountId),
                        inArray(
                            surveyAssignments.surveyId,
                            adventGiftSurveyIds(db),
                        ),
                        inArray(surveyAssignments.status, [
                            'pending',
                            'started',
                        ]),
                    ),
                );
            await deleteAdventGiftSurveyResponses(accountId, db);
        }
        return true;
    });
}

function adventGiftSurveyIds(db: AccountDeletionFenceTransaction) {
    return db
        .select({ id: surveys.id })
        .from(surveys)
        .where(eq(surveys.key, advent2026SurveyKey));
}

function deleteAdventGiftSurveyResponses(
    accountId: string,
    db: AccountDeletionFenceTransaction,
) {
    return db
        .delete(surveyResponses)
        .where(
            and(
                eq(surveyResponses.accountId, accountId),
                inArray(surveyResponses.surveyId, adventGiftSurveyIds(db)),
            ),
        );
}

export async function deleteAdventPhysicalGiftSurveyData(
    accountId: string,
    db: AccountDeletionFenceTransaction,
) {
    const campaignSurveys = adventGiftSurveyIds(db);
    const campaignSends = db
        .select({ id: surveySends.id })
        .from(surveySends)
        .where(inArray(surveySends.surveyId, campaignSurveys));

    await db
        .delete(surveySendDeliveries)
        .where(
            and(
                eq(surveySendDeliveries.accountId, accountId),
                inArray(surveySendDeliveries.sendId, campaignSends),
            ),
        );
    await deleteAdventGiftSurveyResponses(accountId, db);
    await db.execute(sql`
        update ${surveySends}
        set audience = jsonb_set(
            audience,
            '{recipients}',
            coalesce((
                select jsonb_agg(recipient)
                from jsonb_array_elements(audience -> 'recipients') as recipient
                where recipient ->> 'accountId' <> ${accountId}
            ), '[]'::jsonb)
        )
        where survey_id in (${campaignSurveys})
          and audience ->> 'type' = 'explicit'
          and audience -> 'recipients' @> ${JSON.stringify([{ accountId }])}::jsonb
    `);
    await db
        .delete(surveyAssignments)
        .where(
            and(
                eq(surveyAssignments.accountId, accountId),
                inArray(surveyAssignments.surveyId, campaignSurveys),
            ),
        );
}
