import 'server-only';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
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
import {
    type KnowledgeColumn,
    type KnowledgeInput,
    type KnowledgeItem,
    type KnowledgeRelation,
    type KnowledgeSave,
    knowledgePlanner,
    knowledgeTitleKey,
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
    type Actor,
    access,
    type DB,
    forbidden,
    lockSection,
    uuid,
} from './knowledgeAccess';
import {
    knowledgeHash,
    readKnowledgeObject,
    writeKnowledgeObject,
} from './knowledgeObjects';
import { positionPage, treeKey } from './knowledgeOrder';
import {
    knowledgePropertiesSchema,
    knowledgeSaveSchema,
    knowledgeSearchText,
    normalizeKnowledge,
    requireKnowledge,
    validateDocument,
} from './knowledgeValidation';

export { KnowledgeError } from './knowledgeValidation';

const stale =
    'Sadržaj je u međuvremenu izmijenjen. Kopirajte svoje promjene i osvježite stranicu.';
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
              .select({
                  ...summary,
                  parentTitle: terms.length
                      ? sql<
                            string | null
                        >`(select parent.title from knowledge_items parent where parent.id=knowledge_items.parent_id and parent.section_id=knowledge_items.section_id and parent.trashed_at is null)`
                      : sql<null>`null`,
                  treeOrder: sql<string | null>`${items.fields}->>'treeOrder'`,
                  icon: sql<string | null>`${items.fields}->>'icon'`,
                  isPlanner: sql<boolean>`coalesce(${items.kind}='archive' and ${items.fields}->'properties' is null and (${items.fields}->>'planner' in ('project','social') or (${items.fields}->'database' is null and ${items.body} in ('[Projekti](/admin/projects)', '[Planer objava](/admin/social-planner)'))),false)`,
                  isDatabase: sql<boolean>`${items.kind}='archive' and ${items.fields}->'properties' is null`,
              })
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
    const ranked = rows.map(({ treeOrder, icon, ...row }) => ({
        key: treeKey({ ...row, treeOrder }),
        item: { ...row, ...(icon ? { icon } : {}) },
    }));
    ranked.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return { sections: spaces, items: ranked.map(({ item }) => item) };
}
// A section-wide planner route can address the same views as its Knowledge
// landing page when there's an unambiguous source.
export async function readPlannerLanding(
    actor: Actor,
    sectionId: string,
    kind: 'project' | 'social',
) {
    requireKnowledge(actor.admin, forbidden);
    const [section] = await access(storage(), actor, sectionId);
    requireKnowledge(section, forbidden);
    const candidates = await storage()
        .select(full)
        .from(items)
        .where(
            and(
                eq(items.sectionId, section.id),
                eq(items.kind, 'archive'),
                isNull(items.trashedAt),
                sql`${items.fields}->'properties' is null`,
                or(
                    sql`${items.fields}->>'planner'=${kind}`,
                    eq(
                        items.body,
                        kind === 'project'
                            ? '[Projekti](/admin/projects)'
                            : '[Planer objava](/admin/social-planner)',
                    ),
                ),
            ),
        );
    const matches = candidates.filter(
        (item) => knowledgePlanner(item) === kind,
    );
    return matches.length === 1 ? matches[0] : undefined;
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

// The first imported revision is immutable. Subsequent edits share the normal
// document lock, optimistic version check, search update and revision log.
async function validateRecord(
    db: DB,
    data: KnowledgeInput,
    current: KnowledgeItem | undefined,
) {
    const values = data.fields.properties;
    const old = current?.fields.properties;
    if (current)
        requireKnowledge(
            !!values === !!old,
            'Vrsta zapisa ne može se promijeniti.',
        );
    if (!values) {
        const planner = current && knowledgePlanner(current);
        requireKnowledge(
            (current && !current.fields.database) || data.fields.database,
            'Odaberite strukturu baze podataka.',
        );
        if (current?.fields.database)
            requireKnowledge(
                data.fields.database?.titleKey ===
                    current.fields.database.titleKey,
                'Izvorno svojstvo naslova nije moguće promijeniti.',
            );
        requireKnowledge(
            (!data.fields.planner || data.fields.planner === planner) &&
                !(planner && data.fields.database),
        );
        // Legacy imports use an exact Markdown link as a planner marker.
        // A body edit must never turn an ordinary imported table into one.
        requireKnowledge(
            planner || !knowledgePlanner(data),
            'Prije dodavanja ove poveznice spremite prikaz baze podataka.',
        );
        // A newly configured relation must name an active database in this
        // section. Existing dangling links must not prevent unrelated edits.
        const previous = new Map(
            current?.fields.database?.columns.map((c) => [
                c.key,
                c.targetDatabaseId,
            ]),
        );
        const retargeted = data.fields.database?.columns.filter(
            (c) =>
                c.type === 'relation' &&
                previous.has(c.key) &&
                previous.get(c.key) !== c.targetDatabaseId,
        );
        if (current && retargeted?.length) {
            const [used] = await db
                .select({ id: items.id })
                .from(items)
                .where(
                    and(
                        eq(items.sectionId, data.sectionId),
                        eq(items.parentId, current.id),
                        eq(items.kind, 'archive'),
                        isNull(items.trashedAt),
                        or(
                            ...retargeted.map(
                                (c) =>
                                    sql`${items.fields}->'properties'->>${c.key}::text <> ''`,
                            ),
                        ),
                    ),
                )
                .limit(1);
            requireKnowledge(
                !used,
                'Prvo uklonite postojeće veze ili dodajte novo svojstvo.',
            );
        }
        const added = new Set(
            data.fields.database?.columns.flatMap((c) =>
                c.type === 'relation' &&
                c.targetDatabaseId &&
                previous.get(c.key) !== c.targetDatabaseId
                    ? [c.targetDatabaseId]
                    : [],
            ),
        );
        if (added.size) {
            const found = await db
                .select({ id: items.id })
                .from(items)
                .where(
                    and(
                        inArray(items.id, [...added]),
                        eq(items.sectionId, data.sectionId),
                        eq(items.kind, 'archive'),
                        isNull(items.trashedAt),
                        sql`${items.fields}->'database' is not null`,
                    ),
                );
            requireKnowledge(
                found.length === added.size,
                'Povezana baza nije dostupna u ovom prostoru.',
            );
        }
        if (planner) data.fields.planner = planner;
        return;
    }
    requireKnowledge(
        data.parentId && (!current || data.parentId === current.parentId),
        'Zapis mora ostati u svojoj bazi podataka.',
    );
    const [parent] = await db
        .select(full)
        .from(items)
        .where(
            and(
                eq(items.id, data.parentId),
                eq(items.sectionId, data.sectionId),
                isNull(items.trashedAt),
            ),
        );
    requireKnowledge(
        parent?.kind === 'archive' &&
            !parent.fields.properties &&
            !knowledgePlanner(parent),
        'Baza podataka nije dostupna.',
    );
    const schema = parent.fields.database;
    const title =
        schema?.titleKey ??
        (!schema ? knowledgeTitleKey(old ?? values) : undefined);
    if (title) {
        // The title cell is hidden. A follow-up autosave can still carry its
        // pre-rename value. Keep the stored cell until the title itself changes,
        // including blank/long CSV titles with a generated display name.
        const canonical =
            current &&
            current.title === data.title &&
            old &&
            Object.hasOwn(old, title)
                ? old[title]
                : data.title;
        if (values[title] !== canonical) {
            values[title] = canonical;
            requireKnowledge(
                knowledgePropertiesSchema.safeParse(values).success,
                'Svojstva zapisa s naslovom prelaze dopuštenu duljinu.',
            );
        }
    }
    requireKnowledge(
        !old || Object.keys(old).every((k) => Object.hasOwn(values, k)),
        'Svojstva se ne mogu izostaviti pri spremanju.',
    );
    const columns = new Map(schema?.columns.map((c) => [c.key, c]));
    const links = new Set<string>();
    const targets: { id: string; parent: string }[] = [];
    for (const [key, value] of Object.entries(values)) {
        if (old && Object.hasOwn(old, key) && old[key] === value) continue;
        const column = columns.get(key);
        requireKnowledge(
            !schema ||
                column ||
                key === title ||
                (old && Object.hasOwn(old, key)),
            'Svojstvo više nije dostupno.',
        );
        if (!column) continue;
        requireKnowledge(
            column.type !== 'formula' && column.type !== 'rollup',
            'Izračunata svojstva dostupna su samo za čitanje.',
        );
        if (!value) continue;
        switch (column.type) {
            case 'number':
                requireKnowledge(
                    /^-?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value) &&
                        Number.isFinite(Number(value.replace(',', '.'))),
                    'Unesite broj.',
                );
                break;
            case 'date':
                requireKnowledge(
                    z.iso.date().safeParse(value).success ||
                        (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
                            z.iso
                                .datetime({ local: true, precision: -1 })
                                .safeParse(value).success),
                    'Unesite ispravan datum.',
                );
                break;
            case 'url':
                requireKnowledge(
                    z
                        .url({ protocol: /^https?$/ })
                        .max(2048)
                        .safeParse(value).success,
                    'Unesite HTTP ili HTTPS poveznicu.',
                );
                break;
            case 'checkbox':
                requireKnowledge(value === 'true' || value === 'false');
                break;
            case 'relation':
                for (const part of value.split(',')) {
                    const id = uuid(part.trim());
                    links.add(id);
                    if (column.targetDatabaseId)
                        targets.push({ id, parent: column.targetDatabaseId });
                }
                break;
        }
    }
    if (links.size) {
        requireKnowledge(links.size <= 200);
        const found = await db
            .select({
                id: items.id,
                parent: items.parentId,
                record: sql<boolean>`${items.kind}='archive' and ${items.fields}->'properties' is not null`,
            })
            .from(items)
            .where(
                and(
                    inArray(items.id, [...links]),
                    eq(items.sectionId, data.sectionId),
                    isNull(items.trashedAt),
                ),
            );
        requireKnowledge(
            found.length === links.size &&
                targets.every((t) =>
                    found.some(
                        (f) =>
                            f.id === t.id && f.parent === t.parent && f.record,
                    ),
                ),
            'Veza mora voditi na zapis u istom prostoru.',
        );
    }
}

async function mutate(
    actor: Actor,
    change:
        | {
              action: 'save';
              input: KnowledgeSave;
              placement?: { relativeId: string; after: boolean };
          }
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
        const createId = saving ? change.input.createId : undefined;
        const id = ref.id ? uuid(ref.id) : (createId ?? randomUUID());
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
        // A lost response may cause a retry. Never turn creation into an
        // update, even if the caller knows a page's ID.
        if (saving && createId && current) {
            requireKnowledge(
                !current.trashedAt &&
                    current.version === 1 &&
                    current.updatedBy === actor.userId &&
                    isDeepStrictEqual(
                        validateDocument(current),
                        validateDocument(change.input),
                    ),
                stale,
            );
            return current;
        }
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
                !current || current.kind === source.kind,
                forbidden,
            );
        } else {
            requireKnowledge(current, stale);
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
        requireKnowledge(
            actor.admin || data.kind === 'page' || data.kind === 'archive',
            forbidden,
        );
        requireKnowledge(
            actor.admin ||
                isDeepStrictEqual(
                    data.fields.plannerViews,
                    current?.fields.plannerViews,
                ),
            forbidden,
        );
        if (saving) {
            if (change.placement) {
                requireKnowledge(
                    current &&
                        (data.kind === 'page' ||
                            (data.kind === 'archive' &&
                                !data.fields.properties)),
                );
                data.fields.treeOrder = await positionPage(
                    tx,
                    id,
                    data,
                    change.placement,
                );
            } else if (
                current?.fields.treeOrder &&
                data.position === current.position &&
                data.parentId === current.parentId
            ) {
                data.fields.treeOrder = current.fields.treeOrder;
            } else delete data.fields.treeOrder;
        }
        const linked = data.fields.linkedDatabaseId;
        if (linked && linked !== current?.fields.linkedDatabaseId) {
            const [target] = await tx
                .select({ id: items.id })
                .from(items)
                .where(
                    and(
                        eq(items.id, linked),
                        eq(items.sectionId, sectionId),
                        eq(items.kind, 'archive'),
                        isNull(items.trashedAt),
                        sql`${items.fields}->'properties' is null`,
                    ),
                );
            requireKnowledge(
                target,
                'Odaberite bazu podataka u istom prostoru.',
            );
        }
        if (data.kind === 'archive' && saving)
            await validateRecord(tx, data, current);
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
        const cover = data.fields.cover;
        if (cover && z.uuid().safeParse(cover).success) {
            const [file] = await tx
                .select({ mime: files.mime })
                .from(files)
                .where(
                    and(eq(files.id, cover), eq(files.sectionId, sectionId)),
                );
            requireKnowledge(
                file && /^image\/(?:png|jpeg|gif|webp|avif)$/.test(file.mime),
                'Odaberite sliku iz ovog prostora.',
            );
        }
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
export async function reorderKnowledgePage(
    actor: Actor,
    id: string,
    version: number,
    parentId: string | null,
    relativeId: string,
    after: boolean,
) {
    const item = await readKnowledge(actor, uuid(id));
    requireKnowledge(
        item?.section.canEdit &&
            item.item.version === version &&
            typeof after === 'boolean',
        stale,
    );
    const input = knowledgeSaveSchema.parse({ ...item.item, parentId });
    return mutate(actor, {
        action: 'save',
        input,
        placement: { relativeId: uuid(relativeId), after },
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

// Relation choices may span pages in one section. Only load calculation
// inputs for tables reachable from this database, never page bodies.
export async function listKnowledgeRelations(
    actor: Actor,
    sectionId: string,
    databaseId: string,
): Promise<KnowledgeRelation[]> {
    const [section] = await access(storage(), actor, sectionId);
    requireKnowledge(section, forbidden);
    const active = and(
        eq(items.sectionId, section.id),
        isNull(items.trashedAt),
    );
    const choices = await storage()
        .select({
            id: items.id,
            title: items.title,
            parentId: items.parentId,
            isRecord: sql<boolean>`${items.kind}='archive' and ${items.fields}->'properties' is not null`,
            columns: sql<
                KnowledgeColumn[] | null
            >`${items.fields}->'database'->'columns'`,
        })
        .from(items)
        .where(active);
    const schemas = new Map(choices.map((row) => [row.id, row.columns]));
    const targets = new Set([databaseId]);
    for (const id of targets) {
        for (const c of schemas.get(id) ?? []) {
            if (
                c.type === 'relation' &&
                c.targetDatabaseId &&
                schemas.get(c.targetDatabaseId)
            )
                targets.add(c.targetDatabaseId);
        }
    }
    targets.delete(databaseId);
    const rows = targets.size
        ? await storage()
              .select({
                  id: items.id,
                  parent: items.parentId,
                  properties: sql<
                      Record<string, string>
                  >`${items.fields}->'properties'`,
              })
              .from(items)
              .where(
                  and(
                      active,
                      eq(items.kind, 'archive'),
                      inArray(items.parentId, [...targets]),
                      sql`${items.fields}->'properties' is not null`,
                  ),
              )
        : [];
    const inputs = new Map(
        rows.map((row) => [
            row.id,
            Object.fromEntries(
                ((row.parent && schemas.get(row.parent)) || [])
                    .filter(
                        (c) =>
                            ['number', 'checkbox', 'relation'].includes(
                                c.type,
                            ) && Object.hasOwn(row.properties, c.key),
                    )
                    .map((c) => [c.key, row.properties[c.key]]),
            ),
        ]),
    );
    return choices.map(({ columns, ...row }) => ({
        ...row,
        columns: columns ?? undefined,
        properties: inputs.get(row.id),
    }));
}

export async function listKnowledgeTable(actor: Actor, parentId: string) {
    const spaces = await access(storage(), actor);
    return storage()
        .select(full)
        .from(items)
        .where(
            and(
                inArray(
                    items.sectionId,
                    spaces.map((s) => s.id),
                ),
                eq(items.parentId, uuid(parentId)),
                eq(items.kind, 'archive'),
                sql`${items.fields}->'properties' is not null`,
                isNull(items.trashedAt),
            ),
        )
        .orderBy(asc(items.position), asc(items.id));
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
