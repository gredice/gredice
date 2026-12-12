// Client-safe types shared with the one-time Notion importer.
export type KnowledgeKind = 'page' | 'archive' | 'project' | 'social';
export type KnowledgeFields = {
    caption?: string;
    status?: string;
    owner?: string;
    category?: string;
    priority?: 'low' | 'medium' | 'high';
    startDate?: string;
    dueDate?: string;
    issueUrl?: string;
    channels?: string[];
    plannedDate?: string;
    postUrl?: string;
    contentType?: string;
    media?: string[];
    properties?: Record<string, string>;
};

export type KnowledgeInput = {
    sectionId: string;
    kind: KnowledgeKind;
    title: string;
    body: string;
    fields: KnowledgeFields;
    tags: string[];
    parentId: string | null;
    position: number;
};

export type KnowledgeItem = KnowledgeInput & {
    id: string;
    version: number;
    updatedAt: Date;
    updatedBy: string;
    trashedAt: Date | null;
};

export type KnowledgeSave = KnowledgeInput & { id?: string; version?: number };
export type KnowledgeSection = {
    id: string;
    name: string;
    canEdit: boolean;
    canManage: boolean;
    restricted: boolean;
};
export type KnowledgeAttachment = {
    id: string;
    sectionId: string;
    name: string;
    mime: string;
    size: number;
    hash: string;
};
