import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeKind,
    KnowledgeSave,
} from '@gredice/storage/knowledge';

export type Summary = Omit<KnowledgeItem, 'body' | 'fields' | 'updatedBy'> & {
    isDatabase?: boolean;
    isPlanner?: boolean;
    icon?: string;
};
export type KnowledgeQuery = Record<string, string | string[] | undefined>;

export function adminKnowledgePath(
    query: KnowledgeQuery,
    id?: string,
): `/admin/knowledge${'' | `/${string}`}${'' | `?${string}`}` | null {
    if (
        id !== undefined &&
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
    )
        return null;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
            for (const entry of value) params.append(key, entry);
        } else params.append(key, value);
    }
    const path: '/admin/knowledge' | `/admin/knowledge/${string}` = id
        ? `/admin/knowledge/${id}`
        : '/admin/knowledge';
    return params.size ? `${path}?${params}` : path;
}

export const kindLabels: Record<KnowledgeKind, string> = {
    page: 'Stranica',
    archive: 'Baza podataka',
    project: 'Projekt',
    social: 'Plan objave',
};
export const knowledgeTemplates = [
    { label: 'Prazna stranica', body: '' },
    {
        label: 'Upute za rad',
        body: '## Svrha\n\n## Potrebna oprema\n\n## Postupak\n\n1. Priprema\n2. Izvođenje\n\n## Provjera\n\n- [ ] Provjeren rezultat',
    },
    {
        label: 'Sastanak',
        body: '## Sudionici\n\n## Teme\n\n## Odluke\n\n## Zaduženja\n\n- [ ] Zadatak i rok',
    },
    {
        label: 'Obilazak gredica',
        body: '## Zapažanja\n\n| Gredica | Stanje | Radnja |\n| --- | --- | --- |\n| 1 | | |\n\n- [ ] Pregledane fotografije',
    },
    { label: 'Poruka korisniku', body: 'Bok! 👋\n\n\n\nTim Gredice 🌱' },
];
export function ancestors(rows: Summary[], id?: string | null) {
    const map = new Map(rows.map((row) => [row.id, row]));
    const trail: Summary[] = [];
    const seen = new Set<string>();
    let cursor = id;
    while (cursor && !seen.has(cursor)) {
        seen.add(cursor);
        const row = map.get(cursor);
        if (!row) break;
        trail.unshift(row);
        cursor = row.parentId;
    }
    return trail;
}
export function parentOptions(rows: Summary[], id: string) {
    const forbidden = new Set([id]);
    const children = new Map<string, string[]>();
    for (const row of rows) {
        if (!row.parentId) continue;
        const list = children.get(row.parentId) ?? [];
        list.push(row.id);
        children.set(row.parentId, list);
    }
    for (const parent of forbidden)
        for (const child of children.get(parent) ?? []) forbidden.add(child);
    return rows.filter((r) => !forbidden.has(r.id));
}
export function documentDraft({
    id,
    version,
    sectionId,
    kind,
    title,
    body,
    fields,
    tags,
    parentId,
    position,
}: KnowledgeItem): KnowledgeSave {
    return {
        id,
        version,
        sectionId,
        kind,
        title,
        body,
        fields,
        tags,
        parentId,
        position,
    };
}
export function safeRelatedPath(path: unknown) {
    return typeof path === 'string' &&
        /^\/admin\/[a-zA-Z0-9_/%-]+$/.test(path) &&
        path.length < 1024
        ? path
        : '';
}
export function knowledgeLink(label: string, path: string, image = false) {
    return `${image ? '!' : ''}[${label.replace(/[[\]\\\r\n]/g, ' ')}](${path})`;
}
export function fileUrl(id: string) {
    return `/api/knowledge/files/${id}`;
}
export function inlineImage(mime: string) {
    return /^image\/(?:png|jpeg|gif|webp|avif)$/.test(mime);
}
export function imageSource(src: unknown) {
    return typeof src === 'string' &&
        /^\/api\/knowledge\/files\/[a-f0-9-]{36}$/i.test(src)
        ? src
        : undefined;
}

export async function uploadAttachment(
    sectionId: string,
    file: File,
): Promise<KnowledgeAttachment> {
    if (file.size > 4 * 1024 * 1024)
        throw new Error('Najveća veličina datoteke je 4 MB.');
    const form = new FormData();
    form.set('sectionId', sectionId);
    form.set('file', file);
    const response = await fetch('/api/knowledge/files', {
        method: 'POST',
        body: form,
    });
    if (response.status === 401) throw new Error('Prijavite se ponovno.');
    const result = await response.json();
    if (!response.ok || !result.file?.id)
        throw new Error(result.error || 'Prijenos nije uspio.');
    return result.file;
}
export async function uploadFile(sectionId: string, file: File) {
    return fileUrl((await uploadAttachment(sectionId, file)).id);
}

// GFM gives us the list item's exact source offset, including for nested lists.
// Alter only the checkbox marker to preserve original whitespace and other blocks.
export function checkedBody(body: string, offset: number, checked: boolean) {
    if (!Number.isSafeInteger(offset) || offset < 0) return body;
    const prefix = body
        .slice(offset)
        .match(/^(?:[-+*]|\d+[.)])[ \t]+\[[ xX]\]/)?.[0];
    if (!prefix) return body;
    const marker = offset + prefix.length - 2;
    return (
        body.slice(0, marker) + (checked ? 'x' : ' ') + body.slice(marker + 1)
    );
}
