import 'server-only';
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
    knowledgeComments as comments,
    knowledgeItems as items,
    knowledgeMembers as members,
    knowledgeSections as sections,
    users,
} from '../schema';
import { storage } from '../storage';
import {
    type Actor,
    access,
    type DB,
    forbidden,
    lockSection,
    uuid,
} from './knowledgeAccess';
import { knowledgeMentionKey } from './knowledgeInboxRepo';
import { requireKnowledge } from './knowledgeValidation';

async function participants(db: DB, sectionId: string) {
    // Only the owner, named members and (in shared spaces) administrators.
    // Do not surface e-mail addresses or account usernames.
    const rows = await db
        .select({ id: users.id, name: users.displayName })
        .from(sections)
        .innerJoin(
            users,
            and(
                eq(users.isTemporary, false),
                or(
                    eq(users.id, sections.ownerId),
                    and(
                        eq(users.role, 'admin'),
                        eq(sections.restricted, false),
                    ),
                    sql`exists(select 1 from ${members} where ${members.sectionId}=${sections.id} and ${members.userId}=${users.id})`,
                ),
            ),
        )
        .where(eq(sections.id, sectionId))
        .orderBy(asc(users.displayName), asc(users.id));
    return rows.map(({ id, name }, i) => ({
        id,
        name: name || `Član ${i + 1}`,
    }));
}
export async function listKnowledgePeople(actor: Actor, sectionId: string) {
    const [section] = await access(storage(), actor, uuid(sectionId));
    requireKnowledge(section, forbidden);
    if (!section.canEdit) return [];
    return (await participants(storage(), sectionId)).map((person) => ({
        ...person,
        mentionKey: knowledgeMentionKey(sectionId, person.id),
    }));
}
const command = z.discriminatedUnion('type', [
    z.strictObject({
        type: z.literal('post'),
        body: z.string().trim().min(1).max(4000),
        parentId: z.uuid().nullable(),
        mentions: z.array(z.string().min(1).max(255)).max(20),
        requestId: z.uuid(),
    }),
    z.strictObject({
        type: z.literal('resolve'),
        id: z.uuid(),
        resolved: z.boolean(),
    }),
    z.strictObject({ type: z.literal('remove'), id: z.uuid() }),
]);
export type DiscussionCommand = z.input<typeof command>;

async function activePage(db: DB, id: string, sectionId: string) {
    const [page] = await db
        .select({ version: items.version })
        .from(items)
        .where(
            and(
                eq(items.id, uuid(id)),
                eq(items.sectionId, sectionId),
                isNull(items.trashedAt),
            ),
        );
    requireKnowledge(page, forbidden);
    return page;
}

export async function readKnowledgeDiscussion(
    actor: Actor,
    sectionId: string,
    id: string,
) {
    const db = storage();
    const [section] = await access(db, actor, uuid(sectionId));
    requireKnowledge(section, forbidden);
    const page = await activePage(db, id, sectionId);
    const messages = await db
        .select({
            id: comments.id,
            parentId: comments.parentId,
            body: comments.body,
            mentions: comments.mentions,
            mine: sql<boolean>`${comments.authorId}=${actor.userId}`,
            author: users.displayName,
            createdAt: comments.createdAt,
            resolvedAt: comments.resolvedAt,
            deletedAt: comments.deletedAt,
        })
        .from(comments)
        .leftJoin(users, eq(users.id, comments.authorId))
        .where(eq(comments.itemId, id))
        .orderBy(asc(comments.createdAt), asc(comments.id));
    const people = messages.some((row) => row.mentions.length > 0)
        ? await participants(db, sectionId)
        : [];
    const names = new Map(people.map((person) => [person.id, person.name]));
    return {
        version: page.version,
        messages: messages.map(({ mentions, ...m }) => ({
            ...m,
            mentioned: mentions.includes(actor.userId),
            mentions: mentions.map((key) => names.get(key) ?? 'Bivši član'),
            canRemove: section.canEdit && (m.mine || section.canManage),
        })),
    };
}
export async function changeKnowledgeDiscussion(
    actor: Actor,
    sectionId: string,
    id: string,
    input: DiscussionCommand,
) {
    const valid = command.safeParse(input);
    requireKnowledge(valid.success, 'Provjerite sadržaj komentara.');
    const action = valid.data;
    await storage().transaction(async (tx) => {
        await lockSection(tx, actor, uuid(sectionId));
        await activePage(tx, id, sectionId);
        if (action.type === 'post') {
            const [existing] = await tx
                .select({
                    id: comments.id,
                    item: comments.itemId,
                    author: comments.authorId,
                    body: comments.body,
                    parent: comments.parentId,
                })
                .from(comments)
                .where(eq(comments.id, action.requestId));
            if (existing) {
                requireKnowledge(
                    existing.item === id &&
                        existing.author === actor.userId &&
                        existing.parent === action.parentId &&
                        existing.body === action.body,
                    forbidden,
                );
                return;
            }
            if (action.parentId) {
                const [root] = await tx
                    .select({ id: comments.id })
                    .from(comments)
                    .where(
                        and(
                            eq(comments.id, action.parentId),
                            eq(comments.itemId, id),
                            isNull(comments.parentId),
                            isNull(comments.resolvedAt),
                        ),
                    );
                requireKnowledge(root, 'Razgovor više nije otvoren.');
            }
            const mentions = Array.from(new Set(action.mentions));
            if (mentions.length) {
                const people = new Set(
                    (await participants(tx, sectionId)).map((row) => row.id),
                );
                requireKnowledge(
                    mentions.every((key) => people.has(key)),
                    'Odaberite članove ovog prostora.',
                );
            }
            await tx.insert(comments).values({
                id: action.requestId,
                itemId: id,
                parentId: action.parentId,
                body: action.body,
                authorId: actor.userId,
                mentions,
            });
            return;
        }
        const match = and(eq(comments.id, action.id), eq(comments.itemId, id));
        const [current] = await tx
            .select({
                parentId: comments.parentId,
                authorId: comments.authorId,
            })
            .from(comments)
            .where(match);
        requireKnowledge(current, forbidden);
        if (action.type === 'remove') {
            const [section] = await access(tx, actor, sectionId);
            requireKnowledge(
                current.authorId === actor.userId || section?.canManage,
                forbidden,
            );
            await tx
                .update(comments)
                .set({ body: '', mentions: [], deletedAt: new Date() })
                .where(match);
        } else {
            requireKnowledge(!current.parentId, 'Odaberite početak razgovora.');
            await tx
                .update(comments)
                .set({
                    resolvedAt: action.resolved ? new Date() : null,
                    resolvedBy: action.resolved ? actor.userId : null,
                })
                .where(match);
        }
    });
    return readKnowledgeDiscussion(actor, sectionId, id);
}
