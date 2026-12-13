import 'server-only';
import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import {
    knowledgeItems as items,
    knowledgeMembers as members,
    knowledgeSections as spaces,
    users,
} from '../schema';
import { storage } from '../storage';
import { type Actor, access, forbidden, uuid } from './knowledgeAccess';
import { requireKnowledge } from './knowledgeValidation';

// Section-specific identifiers make a mention stable across renames without
// writing an account ID or an email address into Markdown or exports.
export function knowledgeMentionKey(sectionId: string, userId: string) {
    return createHash('sha256')
        .update(JSON.stringify(['mention', sectionId, userId]))
        .digest('hex');
}

export async function listKnowledgePeople(actor: Actor, sectionId: string) {
    const [section] = await access(storage(), actor, uuid(sectionId));
    requireKnowledge(section, forbidden);
    if (!section.canEdit) return [];
    // Only the owner, named members and (in shared spaces) administrators.
    // Do not surface e-mail addresses or account usernames.
    const rows = await storage()
        .select({ id: users.id, name: users.displayName })
        .from(spaces)
        .innerJoin(
            users,
            and(
                eq(users.isTemporary, false),
                or(
                    eq(users.id, spaces.ownerId),
                    and(eq(users.role, 'admin'), eq(spaces.restricted, false)),
                    sql`exists(select 1 from ${members} where ${members.sectionId}=${spaces.id} and ${members.userId}=${users.id})`,
                ),
            ),
        )
        .where(eq(spaces.id, sectionId))
        .orderBy(asc(users.displayName), asc(users.id));
    return rows.map(({ id, name }, i) => ({
        id,
        mentionKey: knowledgeMentionKey(sectionId, id),
        name: name || `Član ${i + 1}`,
    }));
}

export async function listKnowledgeInbox(actor: Actor) {
    const db = storage();
    const sections = await access(db, actor);
    if (!sections.length) return [];
    const scope = new Map(sections.map((s) => [s.id, s.name]));
    const active = and(
        inArray(items.sectionId, [...scope.keys()]),
        isNull(items.trashedAt),
    );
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

    const records = await db
        .select({
            itemId: items.id,
            sectionId: items.sectionId,
            title: items.title,
            at: items.updatedAt,
            mentioned: sql<boolean>`${mentioned}`,
            assigned: sql<boolean>`(${assigned}) is true`,
        })
        .from(items)
        .innerJoin(users, eq(users.id, actor.userId))
        .where(and(active, or(mentioned, assigned)))
        .orderBy(desc(items.updatedAt), items.id)
        .limit(200);
    return records.map(({ sectionId, ...record }) => ({
        ...record,
        section: scope.get(sectionId) ?? '',
    }));
}

export type KnowledgeNotice = Awaited<
    ReturnType<typeof listKnowledgeInbox>
>[number];
