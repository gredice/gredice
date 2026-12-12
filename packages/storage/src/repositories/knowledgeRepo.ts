import 'server-only';
import { randomUUID } from 'node:crypto';
import {
    and,
    asc,
    desc,
    eq,
    inArray,
    isNotNull,
    isNull,
    or,
    sql,
} from 'drizzle-orm';
import { z } from 'zod';
import type {
    KnowledgeInput,
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSection,
} from '../knowledge';
import {
    knowledgeFiles as files,
    knowledgeItems as items,
    knowledgeMembers as members,
    knowledgeRevisions as revisions,
    knowledgeSections as sections,
    users,
} from '../schema';
import { storage } from '../storage';
import {
    knowledgeHash,
    readKnowledgeObject,
    writeKnowledgeObject,
} from './knowledgeObjects';
import {
    defaultKnowledgeSection,
    defaultSection,
    knowledgeSaveSchema,
    knowledgeSearchText,
    normalizeKnowledge,
    requireKnowledge,
    validateDocument,
} from './knowledgeValidation';

export { KnowledgeError } from './knowledgeValidation';

type DB = ReturnType<typeof storage>;
type Actor = { userId: string; admin: boolean };
const forbidden = 'Nemate pristup ovom prostoru.';
const stale =
    'Sadržaj je u međuvremenu izmijenjen. Kopirajte svoje promjene i osvježite stranicu.';
function uuid(value: string) {
    requireKnowledge(z.uuid().safeParse(value).success);
    return value;
}

async function access(db: DB, actor: Actor, sectionId?: string) {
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

async function lockSection(db: DB, actor: Actor, id: string, manage = false) {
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

export async function createKnowledgeSection(
    actor: Actor,
    name: string,
    restricted: boolean,
) {
    requireKnowledge(actor.admin, forbidden);
    requireKnowledge(
        typeof name === 'string' &&
            name.trim() &&
            name.length <= 150 &&
            typeof restricted === 'boolean',
    );
    const [section] = await storage()
        .insert(sections)
        .values({ ownerId: actor.userId, name: name.trim(), restricted })
        .returning({ id: sections.id });
    return section;
}
export async function listKnowledgeMembers(actor: Actor, sectionId: string) {
    const [section] = await access(storage(), actor, sectionId);
    requireKnowledge(section?.canManage, forbidden);
    return storage()
        .select({
            userId: members.userId,
            userName: users.userName,
            access: members.access,
        })
        .from(members)
        .innerJoin(users, eq(users.id, members.userId))
        .where(eq(members.sectionId, sectionId));
}
export async function changeKnowledgeMember(
    actor: Actor,
    sectionId: string,
    userId: string,
    role: 'reader' | 'editor' | 'remove',
) {
    requireKnowledge(
        typeof userId === 'string' &&
            userId.length > 0 &&
            userId.length < 256 &&
            ['reader', 'editor', 'remove'].includes(role),
    );
    await storage().transaction(async (tx) => {
        await lockSection(tx, actor, sectionId, true);
        const [user] = await tx
            .select({ id: users.id, role: users.role })
            .from(users)
            .where(and(eq(users.id, userId), eq(users.isTemporary, false)));
        requireKnowledge(
            user && actor.userId !== userId,
            'Odaberite drugog postojećeg korisnika.',
        );
        const [section] = await tx
            .select()
            .from(sections)
            .where(eq(sections.id, sectionId));
        requireKnowledge(
            section.ownerId !== userId &&
                (section.restricted || user.role !== 'admin'),
            'Korisnik već upravlja ovim prostorom.',
        );
        if (role === 'remove')
            await tx
                .delete(members)
                .where(
                    and(
                        eq(members.sectionId, sectionId),
                        eq(members.userId, userId),
                    ),
                );
        else
            await tx
                .insert(members)
                .values({ sectionId, userId, access: role })
                .onConflictDoUpdate({
                    target: [members.sectionId, members.userId],
                    set: { access: role },
                });
    });
}

const summary = {
    id: items.id,
    sectionId: items.sectionId,
    title: items.title,
    kind: items.kind,
    position: items.position,
    parentId: items.parentId,
    tags: items.tags,
    updatedAt: items.updatedAt,
    version: items.version,
    trashedAt: items.trashedAt,
};
const full = {
    ...summary,
    body: items.body,
    updatedBy: items.updatedBy,
    fields: items.fields,
};

export async function listKnowledge(
    actor: Actor,
    options: { search?: string; trash?: boolean } = {},
) {
    const spaces = await access(storage(), actor);
    const terms = normalizeKnowledge(options.search?.trim().slice(0, 200) ?? '')
        .split(/\s+/)
        .filter(Boolean);
    const rows = spaces.length
        ? await storage()
              .select(summary)
              .from(items)
              .where(
                  and(
                      inArray(
                          items.sectionId,
                          spaces
                              .filter((s) => !options.trash || s.canEdit)
                              .map((s) => s.id),
                      ),
                      options.trash
                          ? isNotNull(items.trashedAt)
                          : isNull(items.trashedAt),
                      ...terms.map(
                          (term) => sql`strpos(${items.searchText},${term})>0`,
                      ),
                  ),
              )
              .orderBy(asc(items.position), asc(items.title), asc(items.id))
        : [];
    return { sections: spaces, items: rows };
}
export async function listPlannerItems(
    actor: Actor,
    kind: 'project' | 'social',
) {
    requireKnowledge(actor.admin, forbidden);
    const spaces = await access(storage(), actor);
    const ids = spaces.map((s) => s.id);
    const [rows, attachments] = await Promise.all([
        storage()
            .select(full)
            .from(items)
            .where(
                and(
                    inArray(items.sectionId, ids),
                    eq(items.kind, kind),
                    isNull(items.trashedAt),
                ),
            )
            .orderBy(asc(items.position), desc(items.updatedAt)),
        kind === 'social'
            ? storage()
                  .select()
                  .from(files)
                  .where(inArray(files.sectionId, ids))
                  .orderBy(asc(files.name))
            : Promise.resolve([]),
    ]);
    return { sections: spaces, items: rows, files: attachments };
}
export async function readKnowledge(actor: Actor, id: string) {
    if (!z.uuid().safeParse(id).success) return null;
    const spaces = await access(storage(), actor);
    const [item] = await storage()
        .select(full)
        .from(items)
        .where(
            and(
                eq(items.id, id),
                inArray(
                    items.sectionId,
                    spaces.map((s) => s.id),
                ),
            ),
        );
    const section = spaces.find((s) => s.id === item?.sectionId);
    if (!item || !section || (!section.canEdit && item.trashedAt)) return null;
    const history = section.canEdit
        ? await storage()
              .select({
                  version: revisions.version,
                  createdAt: revisions.createdAt,
                  action: revisions.action,
                  author: users.displayName,
              })
              .from(revisions)
              .leftJoin(users, eq(revisions.actorId, users.id))
              .where(eq(revisions.itemId, id))
              .orderBy(desc(revisions.version))
        : [];
    return { item, section, history };
}

async function checkParent(db: DB, item: KnowledgeInput, id: string) {
    if (!item.parentId) return;
    const tree = await db
        .select({ id: items.id, parentId: items.parentId, kind: items.kind })
        .from(items)
        .where(
            and(eq(items.sectionId, item.sectionId), isNull(items.trashedAt)),
        );
    const byId = new Map(tree.map((p) => [p.id, p]));
    let parent: string | null = item.parentId;
    const seen = new Set([id]);
    while (parent) {
        const row = byId.get(parent);
        requireKnowledge(
            row && !seen.has(parent),
            'Neispravna ili kružna nadređena stranica.',
        );
        if (item.kind === 'project')
            requireKnowledge(
                row.kind === 'project',
                'Nadređeni zapis mora biti zadatak.',
            );
        seen.add(parent);
        parent = row.parentId;
    }
}

async function mutate(
    actor: Actor,
    change:
        | { action: 'save'; input: KnowledgeSave }
        | {
              action: 'trash' | 'restore';
              id: string;
              version: number;
              revision?: number;
          },
): Promise<KnowledgeItem> {
    return storage().transaction(async (tx) => {
        const saving = change.action === 'save';
        const ref = saving ? change.input : change;
        const id = ref.id ? uuid(ref.id) : randomUUID();
        const sectionId = saving
            ? change.input.sectionId
            : (
                  await tx
                      .select({ sectionId: items.sectionId })
                      .from(items)
                      .where(eq(items.id, id))
              )[0]?.sectionId;
        requireKnowledge(sectionId, forbidden);
        await lockSection(tx, actor, sectionId);
        const [current] = await tx
            .select(full)
            .from(items)
            .where(and(eq(items.id, id), eq(items.sectionId, sectionId)));
        requireKnowledge(
            ref.id
                ? current && current.version === ref.version
                : !current && ref.version === undefined,
            stale,
        );
        const isRestore = change.action === 'restore';
        if (current) requireKnowledge(isRestore || !current.trashedAt, stale);
        let source: KnowledgeInput;
        if (saving) {
            source = change.input;
            requireKnowledge(
                (!current || current.kind === source.kind) &&
                    source.kind !== 'archive',
                'Arhivski zapisi dostupni su samo za čitanje.',
            );
            requireKnowledge(actor.admin || source.kind === 'page', forbidden);
        } else {
            requireKnowledge(current, stale);
            requireKnowledge(
                current.kind !== 'archive',
                'Arhivski zapisi dostupni su samo za čitanje.',
            );
            requireKnowledge(actor.admin || current.kind === 'page', forbidden);
            source = current;
            if (isRestore && change.revision !== undefined) {
                requireKnowledge(Number.isInteger(change.revision));
                const [previous] = await tx
                    .select()
                    .from(revisions)
                    .where(
                        and(
                            eq(revisions.itemId, id),
                            eq(revisions.version, change.revision),
                        ),
                    );
                requireKnowledge(
                    previous &&
                        previous.snapshot.sectionId === sectionId &&
                        previous.snapshot.kind === current.kind,
                );
                source = previous.snapshot;
            } else if (isRestore) requireKnowledge(current.trashedAt);
        }
        const data = validateDocument(source);
        if (change.action === 'trash') {
            const [child] = await tx
                .select({ id: items.id })
                .from(items)
                .where(and(eq(items.parentId, id), isNull(items.trashedAt)))
                .limit(1);
            requireKnowledge(
                !child,
                'Najprije premjestite ili uklonite podređene zapise.',
            );
        } else await checkParent(tx, data, id);
        const media = new Set(data.fields.media ?? []);
        if (media.size) {
            const existing = await tx
                .select({ id: files.id })
                .from(files)
                .where(
                    and(
                        eq(files.sectionId, sectionId),
                        inArray(files.id, [...media]),
                    ),
                );
            requireKnowledge(
                existing.length === media.size,
                'Datoteke moraju biti iz istog prostora.',
            );
        }
        const values = {
            ...data,
            version: (current?.version ?? 0) + 1,
            updatedBy: actor.userId,
            updatedAt: new Date(),
            trashedAt: change.action === 'trash' ? new Date() : null,
            searchText: knowledgeSearchText(data),
        };
        const [item] = current
            ? await tx
                  .update(items)
                  .set(values)
                  .where(
                      and(eq(items.id, id), eq(items.version, current.version)),
                  )
                  .returning(full)
            : await tx
                  .insert(items)
                  .values({ ...values, id })
                  .returning(full);
        requireKnowledge(item, stale);
        await tx.insert(revisions).values({
            itemId: id,
            snapshot: data,
            version: item.version,
            actorId: actor.userId,
            action: current ? change.action : 'create',
        });
        return item;
    });
}
export async function writeKnowledge(actor: Actor, input: KnowledgeSave) {
    const parsed = knowledgeSaveSchema.safeParse(input);
    requireKnowledge(parsed.success, 'Provjerite naslov, datume i poveznice.');
    return mutate(actor, { action: 'save', input: parsed.data });
}
export function changeKnowledgeTrash(
    actor: Actor,
    id: string,
    version: number,
    action: 'trash' | 'restore',
    revision?: number,
) {
    requireKnowledge(action === 'trash' || action === 'restore');
    return mutate(actor, { action, id: uuid(id), version, revision });
}
export async function listKnowledgeFiles(actor: Actor, sectionId: string) {
    const [section] = await access(storage(), actor, sectionId);
    requireKnowledge(section, forbidden);
    return storage()
        .select()
        .from(files)
        .where(eq(files.sectionId, section.id))
        .orderBy(asc(files.name));
}
export async function uploadKnowledgeFile(
    actor: Actor,
    sectionId: string,
    name: string,
    mime: string,
    bytes: Buffer,
) {
    const [section] = await access(storage(), actor, sectionId);
    requireKnowledge(section?.canEdit, forbidden);
    requireKnowledge(
        name.length > 0 &&
            name.length <= 512 &&
            mime.length <= 150 &&
            bytes.length > 0 &&
            bytes.length <= 4 * 1024 * 1024,
        'Najveća veličina datoteke je 4 MB.',
    );
    const file = {
        id: randomUUID(),
        sectionId,
        name,
        mime,
        size: bytes.length,
        hash: knowledgeHash(bytes),
    };
    await writeKnowledgeObject(file, bytes);
    await storage().transaction(async (tx) => {
        await lockSection(tx, actor, sectionId);
        await tx.insert(files).values(file);
    });
    return file;
}
export async function downloadKnowledgeFile(actor: Actor, id: string) {
    const spaces = await access(storage(), actor);
    const [file] = await storage()
        .select()
        .from(files)
        .where(
            and(
                eq(files.id, uuid(id)),
                inArray(
                    files.sectionId,
                    spaces.map((s) => s.id),
                ),
            ),
        );
    requireKnowledge(file, forbidden);
    return { file, bytes: await readKnowledgeObject(file) };
}

export async function listKnowledgeTable(actor: Actor, parentId: string) {
    const spaces = await access(storage(), actor);
    return storage()
        .select({
            id: items.id,
            title: items.title,
            properties: sql<
                Record<string, string>
            >`${items.fields}->'properties'`,
        })
        .from(items)
        .where(
            and(
                inArray(
                    items.sectionId,
                    spaces.map((s) => s.id),
                ),
                eq(items.parentId, uuid(parentId)),
                eq(items.kind, 'archive'),
                isNull(items.trashedAt),
            ),
        )
        .orderBy(asc(items.position));
}

export async function listKnowledgeBacklinks(actor: Actor, path: string) {
    requireKnowledge(path.startsWith('/admin/') && path.length < 1024);
    const spaces = await access(storage(), actor);
    return storage()
        .select({ id: items.id, title: items.title })
        .from(items)
        .where(
            and(
                inArray(
                    items.sectionId,
                    spaces.map((s) => s.id),
                ),
                isNull(items.trashedAt),
                or(
                    sql`strpos(${items.body},${`](${path})`})>0`,
                    sql`strpos(${items.body},${`](https://app.gredice.com${path})`})>0`,
                ),
            ),
        )
        .orderBy(asc(items.title));
}
