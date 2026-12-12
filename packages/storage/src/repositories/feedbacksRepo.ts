import { randomUUID } from 'node:crypto';
import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { feedbacks, type InsertFeedback } from '../schema';
import { storage } from '../storage';

export type UpdateFeedback = Partial<Pick<InsertFeedback, 'comment' | 'score'>>;

const feedbackCursor = cursorCodec(
    'feedback',
    z.object({ createdAt: z.iso.datetime(), id: z.string() }),
);

export async function getFeedbacksPage({
    cursor,
    limit,
}: {
    cursor?: string;
    limit: number;
}) {
    const boundary =
        cursor === undefined ? undefined : feedbackCursor.decode(cursor);
    const rows = await storage().query.feedbacks.findMany({
        extras: {
            cursorTimestamp:
                sql<string>`to_char(${feedbacks.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_timestamp',
                ),
        },
        where: boundary
            ? sql`(${feedbacks.createdAt}, ${feedbacks.id}) < (${boundary.createdAt}::timestamp, ${boundary.id})`
            : undefined,
        orderBy: [desc(feedbacks.createdAt), desc(feedbacks.id)],
        limit: limit + 1,
    });
    const page = cursorPage(rows, limit, (row) =>
        feedbackCursor.encode({ createdAt: row.cursorTimestamp, id: row.id }),
    );
    return {
        items: page.items.map(({ cursorTimestamp, ...row }) => row),
        nextCursor: page.nextCursor,
    };
}

export async function getFeedbacks() {
    return (await getFeedbacksPage({ limit: 1000 })).items;
}

export async function getAdminFeedbackPage({
    topic,
    score,
    page,
}: {
    topic: string;
    score: string;
    page: number;
}) {
    const db = storage();
    const limit = 30;
    const [rows, topics, scores] = await Promise.all([
        db
            .select()
            .from(feedbacks)
            .where(
                and(
                    topic ? eq(feedbacks.topic, topic) : undefined,
                    score === 'unrated'
                        ? or(isNull(feedbacks.score), eq(feedbacks.score, ''))
                        : score
                          ? eq(feedbacks.score, score)
                          : undefined,
                ),
            )
            .orderBy(desc(feedbacks.createdAt), desc(feedbacks.id))
            .limit(limit + 1)
            .offset((page - 1) * limit),
        db
            .selectDistinct({ value: feedbacks.topic })
            .from(feedbacks)
            .orderBy(feedbacks.topic),
        db
            .selectDistinct({ value: feedbacks.score })
            .from(feedbacks)
            .orderBy(feedbacks.score),
    ]);
    return {
        items: rows.slice(0, limit),
        hasNext: rows.length > limit,
        topics: topics.flatMap(({ value }) => (value ? [value] : [])),
        scores: scores.flatMap(({ value }) => (value ? [value] : [])),
    };
}

export async function createFeedback(feedback: InsertFeedback) {
    return (
        await storage()
            .insert(feedbacks)
            .values({
                id: randomUUID(),
                ...feedback,
            })
            .returning({ id: feedbacks.id })
    )[0].id;
}

export async function updateFeedback(id: string, feedback: UpdateFeedback) {
    const updated = await storage()
        .update(feedbacks)
        .set(feedback)
        .where(eq(feedbacks.id, id))
        .returning({
            id: feedbacks.id,
            score: feedbacks.score,
            topic: feedbacks.topic,
        });

    return updated[0] ?? null;
}
