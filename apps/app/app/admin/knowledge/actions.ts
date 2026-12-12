'use server';
import {
    changeKnowledgeDiscussion,
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    type DiscussionCommand,
    KnowledgeError,
    listKnowledge,
    listKnowledgeInbox,
    listKnowledgeTable,
    readKnowledge,
    readKnowledgeDiscussion,
    reorderKnowledgePage,
    writeKnowledge,
} from '@gredice/storage';
import {
    type KnowledgeSave,
    knowledgePlanner,
} from '@gredice/storage/knowledge';
import { revalidatePath } from 'next/cache';
import { KnownPages } from '../../../src/KnownPages';
import { knowledgeActor } from './data';
import { databaseFor } from './databaseModel';
import { documentDraft } from './knowledgeModel';

async function mutate<T>(run: () => Promise<T>) {
    try {
        const item = await run();
        for (const path of [
            KnownPages.Knowledge,
            '/knowledge',
            KnownPages.Projects,
            KnownPages.SocialPlanner,
        ])
            revalidatePath(path, 'layout');
        return { ok: true as const, item };
    } catch (error) {
        return {
            ok: false as const,
            error:
                error instanceof KnowledgeError
                    ? error.message
                    : 'Promjena nije spremljena. Pokušajte ponovno.',
        };
    }
}
export async function saveKnowledge(input: KnowledgeSave) {
    const actor = await knowledgeActor();
    return mutate(() => writeKnowledge(actor, input));
}
export async function moveKnowledge(
    id: string,
    version: number,
    parentId: string | null,
) {
    const actor = await knowledgeActor();
    const result = await mutate(async () => {
        const detail = await readKnowledge(actor, id);
        const item = detail?.item;
        if (
            !item ||
            !detail.section.canEdit ||
            !(
                item.kind === 'page' ||
                (item.kind === 'archive' && !item.fields.properties)
            )
        )
            throw new KnowledgeError('Stranica nije dostupna za premještanje.');
        return writeKnowledge(actor, {
            ...documentDraft(item),
            version,
            parentId,
        });
    });
    return result.ok ? { ok: true } : result;
}
export async function trashKnowledge(id: string, version: number) {
    const actor = await knowledgeActor();
    return mutate(() => changeKnowledgeTrash(actor, id, version, 'trash'));
}
export async function restoreKnowledge(
    id: string,
    version: number,
    revision?: number,
) {
    const actor = await knowledgeActor();
    return mutate(() =>
        changeKnowledgeTrash(actor, id, version, 'restore', revision),
    );
}
export async function addKnowledgeSection(name: string, restricted: boolean) {
    const actor = await knowledgeActor();
    return mutate(() => createKnowledgeSection(actor, name, restricted));
}
export async function changeAccess(
    sectionId: string,
    userId: string,
    role: 'reader' | 'editor' | 'remove',
) {
    const actor = await knowledgeActor();
    return mutate(() => changeKnowledgeMember(actor, sectionId, userId, role));
}

// Keep private terms in the request body, out of browser history and page analytics.
export async function searchKnowledge(query: string): Promise<
    {
        id: string;
        title: string;
        section?: string;
        parentTitle?: string;
        kind: KnowledgeSave['kind'];
        tags: string[];
    }[]
> {
    const actor = await knowledgeActor();
    if (typeof query !== 'string' || !query.trim()) return [];
    const { items, sections } = await listKnowledge(actor, {
        search: query.trim().slice(0, 200),
    });
    const names = new Map(sections.map((s) => [s.id, s.name]));
    return items.map(({ id, title, kind, sectionId, tags, parentTitle }) => ({
        parentTitle: parentTitle ?? undefined,
        id,
        title,
        kind,
        tags,
        section: names.get(sectionId),
    }));
}

export async function getKnowledgeInbox() {
    return listKnowledgeInbox(await knowledgeActor());
}

export async function reorderKnowledge(
    id: string,
    version: number,
    parentId: string | null,
    relativeId: string,
    after: boolean,
) {
    const actor = await knowledgeActor();
    return mutate(() =>
        reorderKnowledgePage(actor, id, version, parentId, relativeId, after),
    );
}

async function editablePage(
    actor: Awaited<ReturnType<typeof knowledgeActor>>,
    id: string,
    version: number,
) {
    const detail = await readKnowledge(actor, id);
    const item = detail?.item;
    if (
        !detail?.section.canEdit ||
        !item ||
        item.trashedAt ||
        item.version !== version ||
        !(
            item.kind === 'page' ||
            (item.kind === 'archive' && !item.fields.properties)
        )
    )
        throw new KnowledgeError(
            'Stranica je izmijenjena ili nedostupna. Osvježite popis.',
        );
    return item;
}
export async function renameKnowledge(
    id: string,
    version: number,
    title: string,
) {
    const actor = await knowledgeActor();
    return mutate(async () => {
        const page = await editablePage(actor, id, version);
        return writeKnowledge(actor, { ...documentDraft(page), title });
    });
}
export async function duplicateKnowledge(id: string, version: number) {
    const actor = await knowledgeActor();
    return mutate(async () => {
        const page = await editablePage(actor, id, version);
        if (knowledgePlanner(page))
            throw new KnowledgeError('Planer nije moguće duplicirati.');
        const fields = { ...page.fields };
        delete fields.treeOrder;
        if (page.kind === 'archive' && !fields.database)
            fields.database = databaseFor(
                page,
                await listKnowledgeTable(actor, id),
            );
        return writeKnowledge(actor, {
            ...documentDraft(page),
            fields,
            id: undefined,
            version: undefined,
            title: `Kopija · ${page.title}`.slice(0, 512),
        });
    });
}

export async function loadKnowledgeDatabase(sectionId: string, id: string) {
    const actor = await knowledgeActor();
    const parent = (await readKnowledge(actor, id))?.item;
    if (
        !parent ||
        parent.sectionId !== sectionId ||
        parent.kind !== 'archive' ||
        parent.fields.properties ||
        knowledgePlanner(parent) ||
        parent.trashedAt
    )
        return null;
    const rows = await listKnowledgeTable(actor, id);
    return { parent, rows };
}
export async function loadKnowledgePreview(sectionId: string, id: string) {
    const actor = await knowledgeActor();
    const detail = await readKnowledge(actor, id);
    const row = detail?.item;
    if (
        !detail ||
        !row?.parentId ||
        row.trashedAt ||
        row.sectionId !== sectionId ||
        row.kind !== 'archive' ||
        !row.fields.properties
    )
        return null;
    const parent = (await readKnowledge(actor, row.parentId))?.item;
    if (
        !parent ||
        parent.trashedAt ||
        parent.sectionId !== sectionId ||
        parent.kind !== 'archive' ||
        parent.fields.properties
    )
        return null;
    const rows = await listKnowledgeTable(actor, parent.id);
    return {
        row,
        canEdit: detail.section.canEdit,
        history: detail.history,
        columns: databaseFor(parent, rows).columns,
        siblings: rows.map(({ id, fields }) => ({
            id,
            properties: fields.properties,
        })),
    };
}

export async function discussKnowledge(
    sectionId: string,
    id: string,
    input?: DiscussionCommand,
) {
    const actor = await knowledgeActor();
    try {
        const discussion =
            input === undefined
                ? await readKnowledgeDiscussion(actor, sectionId, id)
                : await changeKnowledgeDiscussion(actor, sectionId, id, input);
        return { ok: true as const, discussion };
    } catch (error) {
        return {
            ok: false as const,
            error:
                error instanceof KnowledgeError
                    ? error.message
                    : 'Komentari trenutačno nisu dostupni.',
        };
    }
}

export async function loadLatestKnowledge(id: string) {
    const actor = await knowledgeActor();
    const page = await readKnowledge(actor, id);
    return page?.section.canEdit && !page.item.trashedAt ? page.item : null;
}
