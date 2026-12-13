'use client';
import type {
    KnowledgeAttachment,
    KnowledgeItem,
    KnowledgeRelation,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { createContext, useContext } from 'react';
import type {
    loadKnowledgeDatabase,
    saveKnowledge,
    trashKnowledge,
} from './actions';
import type { Summary } from './knowledgeModel';
import type { changePersonalView } from './personalViewActions';
export type Workspace = {
    sectionId: string;
    preferenceScope?: string;
    activeRecordId?: string;
    mentionTarget?: string;
    currentId?: string;
    base: '/knowledge' | '/admin/knowledge';
    today: string;
    canEdit: boolean;
    files: KnowledgeAttachment[];
    rows: Summary[];
    people: { id: string; name: string; mentionKey?: string }[];
    saveAction: typeof saveKnowledge;
    trashAction: typeof trashKnowledge;
    loadDatabaseAction: (
        ...args: Parameters<typeof loadKnowledgeDatabase>
    ) => Promise<EmbeddedData | null>;
    personalViewAction?: typeof changePersonalView;
};
export type EmbeddedData = {
    parent: KnowledgeItem;
    rows: KnowledgeItem[];
    personalViews?: KnowledgeView[];
    relations?: KnowledgeRelation[];
};
export const KnowledgeContext = createContext<Workspace | null>(null);
export function useKnowledgeContext() {
    return useContext(KnowledgeContext);
}
const nobody: Workspace['people'] = [];
export function useKnowledgePeople() {
    return useKnowledgeContext()?.people ?? nobody;
}
