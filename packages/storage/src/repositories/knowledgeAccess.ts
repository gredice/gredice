import 'server-only';
import { and, asc, eq, isNotNull, or } from 'drizzle-orm';
import { z } from 'zod';
import type { KnowledgeSection } from '../knowledge';
import {
    knowledgeMembers as members,
    knowledgeSections as sections,
} from '../schema';
import type { storage } from '../storage';
import {
    defaultKnowledgeSection,
    defaultSection,
    requireKnowledge,
} from './knowledgeValidation';
export type DB = ReturnType<typeof storage>;
export type Actor = { userId: string; admin: boolean };
export const forbidden = 'Nemate pristup ovom prostoru.';
export function uuid(value: string) {
    requireKnowledge(z.uuid().safeParse(value).success);
    return value;
}

export async function access(db: DB, actor: Actor, sectionId?: string) {
    const rows = await db
        .select({
            id: sections.id,
            name: sections.name,
            restricted: sections.restricted,
            ownerId: sections.ownerId,
            access: members.access,
        })
        .from(sections)
        .leftJoin(
            members,
            and(
                eq(members.sectionId, sections.id),
                eq(members.userId, actor.userId),
            ),
        )
        .where(
            and(
                sectionId ? eq(sections.id, uuid(sectionId)) : undefined,
                or(
                    isNotNull(members.userId),
                    actor.admin
                        ? or(
                              eq(sections.restricted, false),
                              eq(sections.ownerId, actor.userId),
                          )
                        : undefined,
                ),
            ),
        )
        .orderBy(asc(sections.name));
    const list: KnowledgeSection[] = rows.map((row) => {
        const canManage =
            actor.admin &&
            (row.ownerId === actor.userId ||
                row.id === defaultKnowledgeSection);
        return {
            id: row.id,
            name: row.name,
            restricted: row.restricted,
            canManage,
            canEdit:
                canManage ||
                row.access === 'editor' ||
                (!row.access && actor.admin && !row.restricted),
        };
    });
    if (
        actor.admin &&
        (!sectionId || sectionId === defaultKnowledgeSection) &&
        !list.some((s) => s.id === defaultKnowledgeSection)
    ) {
        list.unshift({
            id: defaultKnowledgeSection,
            name: defaultSection.name,
            restricted: false,
            canEdit: true,
            canManage: true,
        });
    }
    return list.sort(
        (a, b) =>
            Number(b.id === defaultKnowledgeSection) -
            Number(a.id === defaultKnowledgeSection),
    );
}

export async function lockSection(
    db: DB,
    actor: Actor,
    id: string,
    manage = false,
) {
    if (id === defaultKnowledgeSection && actor.admin)
        await db.insert(sections).values(defaultSection).onConflictDoNothing();
    const [locked] = await db
        .select({ id: sections.id })
        .from(sections)
        .where(eq(sections.id, uuid(id)))
        .for('update');
    requireKnowledge(locked, forbidden);
    const [section] = await access(db, actor, id);
    requireKnowledge(manage ? section?.canManage : section?.canEdit, forbidden);
}
