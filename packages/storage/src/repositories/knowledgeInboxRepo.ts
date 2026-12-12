import 'server-only';
import { createHash } from 'node:crypto';
import { and, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
    knowledgeComments as comments,
    knowledgeItems as items,
    users,
} from '../schema';
import { storage } from '../storage';
import { type Actor, access } from './knowledgeAccess';

// Section-specific identifiers make a mention stable across renames without
// writing an account ID or an email address into Markdown or exports.
export function knowledgeMentionKey(sectionId: string, userId: string) {
    return createHash('sha256')
        .update(JSON.stringify(['mention', sectionId, userId]))
        .digest('hex');
}

export type KnowledgeNotice = {
    key: string;
    itemId: string;
    title: string;
    section: string;
    at: Date;
    reason: 'mention' | 'reply' | 'discussion' | 'assignment' | 'page';
    commentId?: string;
    excerpt?: string;
};

export async function listKnowledgeInbox(
    actor: Actor,
): Promise<KnowledgeNotice[]> {
    const db = storage();
    const sections = await access(db, actor);
    if (!sections.length) return [];
    const scope = new Map(sections.map((s) => [s.id, s.name]));
    const active = and(
        inArray(items.sectionId, [...scope.keys()]),
        isNull(items.trashedAt),
    );
    const thread = alias(comments, 'thread');
    const page = {
        itemId: items.id,
        sectionId: items.sectionId,
        title: items.title,
    };
    const mentioned = or(
        ...sections.map((s) =>
            and(
                eq(items.sectionId, s.id),
                sql`strpos(${items.body},${`](#member-${knowledgeMentionKey(s.id, actor.userId)})`})>0`,
            ),
        ),
    );
    // The planners also accept legacy free-text owners. Never guess a partial
    // name or treat ambiguous display names in the same section as an assignment.
    const assigned = and(
        inArray(items.kind, ['project', 'social']),
        sql`coalesce(${items.fields}->>'status','') not in ('done','published')`,
        sql`nullif(lower(trim(${items.fields}->>'owner')),'') = lower(trim(${users.displayName}))`,
        sql`not exists (select 1 from users other
        join knowledge_sections space on space.id=${items.sectionId}
        where other.id<>${actor.userId} and not other.is_temporary
        and lower(trim(other.display_name))=lower(trim(${users.displayName}))
        and (space.owner_id=other.id or (not space.restricted and other.role='admin')
            or exists(select 1 from knowledge_members m where m.user_id=other.id and m.section_id=space.id)))`,
    );
    const [notes, messages] = await Promise.all([
        db
            .select({
                ...page,
                at: items.updatedAt,
                version: items.version,
                mentioned: sql<boolean>`${mentioned}`,
            })
            .from(items)
            .innerJoin(users, eq(users.id, actor.userId))
            .where(and(active, or(mentioned, assigned)))
            .orderBy(desc(items.updatedAt), items.id)
            .limit(200),
        db
            .select({
                ...page,
                at: comments.createdAt,
                commentId: comments.id,
                excerpt: sql<string>`left(${comments.body},160)`,
                mentioned: sql<boolean>`${actor.userId} = any(${comments.mentions})`,
                reply: sql<boolean>`${thread.authorId}=${actor.userId} or exists(
                select 1 from knowledge_comments prior where prior.parent_id=${thread.id}
                and prior.author_id=${actor.userId} and prior.created_at<${comments.createdAt}
                and prior.deleted_at is null)`,
            })
            .from(comments)
            .innerJoin(items, eq(items.id, comments.itemId))
            .innerJoin(
                thread,
                and(
                    eq(thread.itemId, items.id),
                    eq(
                        thread.id,
                        sql`coalesce(${comments.parentId},${comments.id})`,
                    ),
                ),
            )
            .where(
                and(
                    active,
                    ne(comments.authorId, actor.userId),
                    isNull(comments.deletedAt),
                    isNull(thread.resolvedAt),
                ),
            )
            .orderBy(desc(comments.createdAt), comments.id)
            .limit(300),
    ]);
    const results: KnowledgeNotice[] = [];
    for (const { sectionId, mentioned, version, ...note } of notes)
        results.push({
            ...note,
            section: scope.get(sectionId) ?? '',
            reason: mentioned ? 'page' : 'assignment',
            key: `${note.itemId}-${version}`,
        });
    for (const { sectionId, mentioned, reply, ...message } of messages)
        results.push({
            ...message,
            section: scope.get(sectionId) ?? '',
            reason: mentioned ? 'mention' : reply ? 'reply' : 'discussion',
            key: message.commentId,
        });
    return results.sort((a, b) => b.at.getTime() - a.at.getTime());
}
