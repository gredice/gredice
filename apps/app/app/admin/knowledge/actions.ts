'use server';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    KnowledgeError,
    listKnowledge,
    writeKnowledge,
} from '@gredice/storage';
import type { KnowledgeSave } from '@gredice/storage/knowledge';
import { revalidatePath } from 'next/cache';
import { KnownPages } from '../../../src/KnownPages';
import { knowledgeActor } from './data';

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
export async function searchKnowledge(query: string) {
    const actor = await knowledgeActor();
    if (typeof query !== 'string' || !query.trim()) return [];
    const { items, sections } = await listKnowledge(actor, {
        search: query.trim().slice(0, 200),
    });
    const names = new Map(sections.map((s) => [s.id, s.name]));
    return items.map(({ id, title, kind, sectionId, tags }) => ({
        id,
        title,
        kind,
        tags,
        section: names.get(sectionId),
    }));
}
