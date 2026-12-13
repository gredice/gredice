import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeSort,
} from '@gredice/storage/knowledge';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import { plannerOrder } from './boardModel';

export const projectStatuses = [
    { value: 'idea', label: 'Ideja', color: 'neutral' },
    { value: 'todo', label: 'Za napraviti', color: 'warning' },
    { value: 'in-progress', label: 'U tijeku', color: 'info' },
    { value: 'done', label: 'Završeno', color: 'success' },
] as const;

export const projectPriorities = [
    { value: 'high', label: 'Visok', color: 'error' },
    { value: 'medium', label: 'Srednji', color: 'warning' },
    { value: 'low', label: 'Nizak', color: 'neutral' },
] as const;

export function projectStatus(value?: string) {
    return (
        projectStatuses.find((status) => status.value === value) ??
        projectStatuses[1]
    );
}

export function projectIssueUrl(value?: string) {
    if (!value || !URL.canParse(value)) return undefined;
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
        ? url.href
        : undefined;
}

export function projectDraft(item: KnowledgeItem): KnowledgeSave {
    const {
        id,
        version,
        title,
        sectionId,
        body,
        fields,
        tags,
        parentId,
        position,
    } = item;
    return {
        kind: 'project',
        id,
        version,
        title,
        sectionId,
        body,
        fields,
        tags,
        parentId,
        position,
    };
}

export function newProject(
    sectionId: string,
    parent?: KnowledgeItem,
): KnowledgeSave {
    return {
        kind: 'project',
        sectionId: parent?.sectionId ?? sectionId,
        parentId: parent?.id ?? null,
        title: '',
        fields: { status: 'todo', category: parent?.fields.category },
        tags: [],
        body: '',
        position: 0,
    };
}

// A move must not make any of this task's descendants its new parent.
export function projectParents(items: KnowledgeItem[], draft: KnowledgeSave) {
    const candidates = items.filter(
        (item) => item.sectionId === draft.sectionId,
    );
    if (!draft.id) return candidates;
    const excluded = new Set([draft.id]);
    for (const { item, parent } of projectRows(candidates)) {
        if (parent && excluded.has(parent.id)) excluded.add(item.id);
    }
    return candidates.filter((item) => !excluded.has(item.id));
}

export function projectRows(items: KnowledgeItem[], sort?: KnowledgeSort) {
    // Sort siblings before traversal so a subtask always follows its parent.
    const ordered = sort ? items.toSorted(plannerOrder(sort)) : items;
    const children = new Map<string, KnowledgeItem[]>();
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const item of ordered) {
        if (item.parentId) {
            const siblings = children.get(item.parentId) ?? [];
            siblings.push(item);
            children.set(item.parentId, siblings);
        }
    }

    const roots = ordered.filter(
        (item) => !item.parentId || !byId.has(item.parentId),
    );
    const pending = roots.reverse().map((item) => ({ item, depth: 0 }));
    const rows = [];
    while (pending.length) {
        const node = pending.pop();
        if (!node) break;
        const { item, depth } = node;
        const childrenOfItem = children.get(item.id) ?? [];
        rows.push({
            item,
            depth,
            parent: item.parentId ? byId.get(item.parentId) : undefined,
            status: projectStatus(item.fields.status),
            children: childrenOfItem,
            total: childrenOfItem.length,
            done: childrenOfItem.filter(
                (child) => child.fields.status === 'done',
            ).length,
        });
        for (const child of childrenOfItem.toReversed()) {
            pending.push({ item: child, depth: depth + 1 });
        }
    }
    return rows;
}

export type ProjectRow = ReturnType<typeof projectRows>[number];

export function filterProjects(
    rows: ProjectRow[],
    filters: Record<string, string>,
    query: string,
    today: string,
) {
    const terms = normalizeAdminNavSearch(query).split(/\s+/u).filter(Boolean);
    return rows.filter(({ item, status, parent }) => {
        const { fields } = item;
        if (filters.status && status.value !== filters.status) return false;
        if (filters.section && item.sectionId !== filters.section) return false;
        if (filters.priority && fields.priority !== filters.priority)
            return false;
        if (filters.owner && fields.owner !== filters.owner) return false;
        if (filters.category && fields.category !== filters.category)
            return false;
        if (filters.scope === 'roots' && parent) return false;
        if (filters.scope === 'open' && status.value === 'done') return false;
        if (filters.scope === 'unassigned' && fields.owner) return false;
        if (
            filters.scope === 'overdue' &&
            (!fields.dueDate ||
                fields.dueDate >= today ||
                status.value === 'done')
        )
            return false;
        if (!terms.length) return true;
        const haystack = normalizeAdminNavSearch(
            [
                item.title,
                parent?.title,
                fields.category,
                fields.owner,
                item.body,
                ...item.tags,
            ].join(' '),
        );
        return terms.every((term) => haystack.includes(term));
    });
}

export function projectOptions(
    items: KnowledgeItem[],
    field: 'category' | 'owner',
) {
    const values = items.flatMap(({ fields }) =>
        fields[field] ? [fields[field]] : [],
    );
    return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, 'hr'));
}
