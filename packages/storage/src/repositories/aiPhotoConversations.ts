import 'server-only';
import {
    getRaisedBedAnalysisConversationId,
    raisedBedAnalysisChatText,
    sanitizeRaisedBedAiMarkdown,
} from '@gredice/js/ai';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
    aiChatConversations,
    aiChatMessages,
    events,
    gardens,
    raisedBeds,
} from '../schema';
import { storage } from '../storage';
import { knownEventTypes } from './eventsRepo';

type PhotoConversation = typeof aiChatConversations.$inferSelect & {
    messages: Array<typeof aiChatMessages.$inferSelect>;
    sortAt: string;
};

export type AiChatConversationPosition = { id: string; sortAt: string };

/** Saved analyses are already durable events, even before a user sends a follow-up. */
export async function getAiPhotoConversations({
    accountId,
    userId,
    analysisId,
    page,
    limit,
}: {
    accountId: string;
    userId: string;
    analysisId?: number;
    limit: number;
    page?: { after?: AiChatConversationPosition };
}): Promise<PhotoConversation[]> {
    const conversationId = sql<string>`concat('analysis-', ${events.id}, '-', ${userId}::text) collate "C"`;
    const rows = await storage()
        .select({
            event: events,
            gardenId: gardens.id,
            raisedBedId: raisedBeds.id,
            raisedBedName: raisedBeds.name,
            sortAt: sql<string>`to_char(${events.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        })
        .from(events)
        .innerJoin(
            raisedBeds,
            sql`split_part(${events.aggregateId}, '|', 1) = ${raisedBeds.id}::text`,
        )
        .innerJoin(gardens, eq(gardens.id, raisedBeds.gardenId))
        .where(
            and(
                sql`${events.type} in ('raisedBed.aiAnalysis', 'raisedBedField.aiAnalysis')`,
                eq(raisedBeds.accountId, accountId),
                eq(gardens.accountId, accountId),
                eq(raisedBeds.isDeleted, false),
                // Current bed ownership cannot establish ownership of an older analysis.
                sql`${events.data}->>'accountId' = ${accountId}`,
                sql`jsonb_typeof(${events.data}->'markdown') = 'string' AND length(trim(${events.data}->>'markdown')) > 0`,
                analysisId === undefined
                    ? undefined
                    : eq(events.id, analysisId),
                page
                    ? sql`not exists (
                        select 1 from ${aiChatConversations}
                        inner join ${aiChatMessages}
                            on ${aiChatMessages.conversationId} = ${aiChatConversations.id}
                        where ${aiChatConversations.id} = ${conversationId}
                            and ${aiChatConversations.accountId} = ${accountId}
                            and ${aiChatConversations.userId} = ${userId}
                    )`
                    : undefined,
                page?.after
                    ? sql`${events.createdAt} <= ${page.after.sortAt}::timestamp and
                          (${events.createdAt}, ${conversationId}) < (${page.after.sortAt}::timestamp, ${page.after.id}::text collate "C")`
                    : undefined,
                page
                    ? sql`(${events.type} <> ${knownEventTypes.raisedBedFields.aiAnalysis}
                        or ${events.aggregateId} ~ '^[0-9]+[|][0-9]{1,10}$')`
                    : undefined,
            ),
        )
        .orderBy(
            desc(events.createdAt),
            desc(page ? conversationId : events.id),
        )
        .limit(limit);

    return rows.flatMap(
        ({ event, gardenId, raisedBedId, raisedBedName, sortAt }) => {
            if (
                !event.data ||
                typeof event.data !== 'object' ||
                Array.isArray(event.data)
            )
                return [];
            const data = Object.fromEntries(Object.entries(event.data));
            if (typeof data.markdown !== 'string' || !data.markdown.trim())
                return [];
            const field =
                event.type === knownEventTypes.raisedBedFields.aiAnalysis
                    ? Number(event.aggregateId.split('|')[1])
                    : undefined;
            if (field !== undefined && (!Number.isInteger(field) || field < 0))
                return [];
            const imageUrls = Array.isArray(data.imageUrls)
                ? data.imageUrls.filter(
                      (url): url is string =>
                          typeof url === 'string' && Boolean(url),
                  )
                : typeof data.imageUrl === 'string'
                  ? [data.imageUrl]
                  : [];
            const id = getRaisedBedAnalysisConversationId(event.id, userId);
            return [
                {
                    id,
                    accountId,
                    userId,
                    gardenId,
                    raisedBedId,
                    title: `Analiza fotografija: ${raisedBedName}${field === undefined ? '' : ` · polje ${field + 1}`}`,
                    model: typeof data.model === 'string' ? data.model : null,
                    status: 'active',
                    createdAt: event.createdAt,
                    updatedAt: event.createdAt,
                    lastMessageAt: event.createdAt,
                    sortAt,
                    messages: [
                        {
                            id: `${id}-0`,
                            conversationId: id,
                            role: 'assistant',
                            createdAt: event.createdAt,
                            metadata: {
                                createdAt: event.createdAt.toISOString(),
                                photoAnalysis: {
                                    gardenId,
                                    entryName: 'Fotografiranje gredice',
                                    imageUrls,
                                    positionIndex: field,
                                },
                            },
                            parts: [
                                {
                                    type: 'text',
                                    text: raisedBedAnalysisChatText({
                                        analysisMarkdown:
                                            sanitizeRaisedBedAiMarkdown(
                                                data.markdown,
                                            ),
                                        positionIndex: field,
                                        referenceDate:
                                            typeof data.referenceDate ===
                                            'string'
                                                ? data.referenceDate
                                                : undefined,
                                    }),
                                },
                            ],
                        },
                    ],
                },
            ];
        },
    );
}

export function photoAnalysisIdForUser(conversationId: string, userId: string) {
    const suffix = `-${userId}`;
    if (
        !conversationId.startsWith('analysis-') ||
        !conversationId.endsWith(suffix)
    )
        return undefined;
    const value = conversationId.slice('analysis-'.length, -suffix.length);
    if (!/^[1-9]\d*$/.test(value)) return undefined;
    const id = Number(value);
    return Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : undefined;
}
