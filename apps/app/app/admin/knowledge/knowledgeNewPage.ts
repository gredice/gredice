import type {
    KnowledgeItem,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import {
    type KnowledgeQuery,
    knowledgeLink,
    type Summary,
    safeRelatedPath,
} from './knowledgeModel';

type Destination = {
    base: '/knowledge' | '/admin/knowledge';
    sectionId: string;
    parentId?: string | null;
    related?: string;
};

// Use a stable route for the editor so saving the first revision never
// remounts the text area or moves the cursor while typing.
export function newKnowledgePage({
    base,
    sectionId,
    parentId,
    related,
}: Destination): `${Destination['base']}/${string}?${string}` {
    const params = new URLSearchParams({ new: '1', section: sectionId });
    if (parentId) params.set('parent', parentId);
    const path = safeRelatedPath(related);
    if (path) params.set('related', path);
    return `${base}/${crypto.randomUUID()}?${params}`;
}

export function blankKnowledgePage(
    id: string,
    query: KnowledgeQuery,
    sections: KnowledgeSection[],
    rows: Summary[],
) {
    if (
        query.new !== '1' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
            id,
        )
    )
        return null;
    const section = sections.find((s) => s.id === query.section);
    if (!section?.canEdit) return null;
    const parent = rows.find(
        (row) =>
            row.id === query.parent &&
            row.sectionId === section.id &&
            !row.trashedAt,
    );
    if (query.parent !== undefined && !parent) return null;
    const path = safeRelatedPath(query.related);
    const item: KnowledgeItem = {
        id,
        sectionId: section.id,
        parentId: parent?.id ?? null,
        kind: 'page',
        title: '',
        body: path ? knowledgeLink('Povezani zapis', path) : '',
        tags: [],
        fields: {},
        position: 0,
        version: 0,
        updatedAt: new Date(0),
        updatedBy: '',
        trashedAt: null,
    };
    return { item, section, history: [] };
}
