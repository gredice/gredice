'use client';
import { createContext } from 'react';
export const KnowledgeCreation = createContext<
    ((parentId?: string | null) => Promise<void>) | null
>(null);
