'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { KnowledgeLayout, type LayoutProps } from './KnowledgeLayout';
import { KnowledgeCreation } from './knowledgeCreation';
import { flushKnowledgeDrafts } from './knowledgeDrafts';
import { newKnowledgePage } from './knowledgeNewPage';

export function KnowledgeShell(props: LayoutProps) {
    const { base, section, related } = props;
    const router = useRouter();
    const [error, setError] = useState('');
    const create = useCallback(
        async (parentId?: string | null) => {
            if (!section.canEdit) return;
            setError('');
            if (!(await flushKnowledgeDrafts())) {
                setError('Završite spremanje promjena ili slanje komentara.');
                return;
            }
            router.push(
                newKnowledgePage({
                    base,
                    sectionId: section.id,
                    parentId,
                    related: parentId ? undefined : related,
                }),
            );
        },
        [base, router, section.id, section.canEdit, related],
    );
    useEffect(() => {
        if (!section.canEdit) return;
        function shortcut(e: KeyboardEvent) {
            if (
                e.defaultPrevented ||
                e.isComposing ||
                !(e.metaKey || e.ctrlKey) ||
                !e.altKey ||
                e.shiftKey ||
                e.code !== 'KeyN' ||
                document.querySelector('[role="dialog"]')
            )
                return;
            e.preventDefault();
            void create();
        }
        document.addEventListener('keydown', shortcut);
        return () => document.removeEventListener('keydown', shortcut);
    }, [create, section.canEdit]);
    return (
        <KnowledgeCreation value={create}>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            <KnowledgeLayout
                {...props}
                onCreateChild={
                    section.canEdit ? (row) => void create(row.id) : undefined
                }
                onCreateRoot={section.canEdit ? () => void create() : undefined}
            />
        </KnowledgeCreation>
    );
}
