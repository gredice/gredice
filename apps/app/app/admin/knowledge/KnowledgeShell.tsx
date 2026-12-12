'use client';
import { useState } from 'react';
import { KnowledgeCreate } from './KnowledgeCreate';
import { KnowledgeLayout, type LayoutProps } from './KnowledgeLayout';
import type { Summary } from './knowledgeModel';

export function KnowledgeShell(props: LayoutProps) {
    const [parent, setParent] = useState<Summary | null>();
    return (
        <>
            <KnowledgeLayout
                {...props}
                onCreateChild={setParent}
                onCreateRoot={
                    props.section.canEdit ? () => setParent(null) : undefined
                }
            />
            {parent !== undefined &&
                props.section.canEdit &&
                (!parent || parent.sectionId === props.section.id) && (
                    <KnowledgeCreate
                        key={parent?.id ?? 'root'}
                        sectionId={props.section.id}
                        parentId={parent?.id ?? null}
                        base={props.base}
                        openChild
                        onClose={() => setParent(undefined)}
                    />
                )}
        </>
    );
}
