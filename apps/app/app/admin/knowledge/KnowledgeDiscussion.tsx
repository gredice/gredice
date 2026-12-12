'use client';
import { useRouter } from 'next/navigation';
import { discussKnowledge } from './actions';
import { KnowledgeDiscussionPanel } from './KnowledgeDiscussionPanel';
import { useKnowledgeContext } from './knowledgeHooks';

export function KnowledgeDiscussion({
    id,
    target,
}: {
    id: string;
    target?: string;
}) {
    const context = useKnowledgeContext();
    const router = useRouter();
    if (!context) return null;
    return (
        <KnowledgeDiscussionPanel
            id={id}
            target={target}
            sectionId={context.sectionId}
            canEdit={context.canEdit}
            people={context.people}
            version={context.rows.find((row) => row.id === id)?.version}
            request={discussKnowledge}
            refresh={() => router.refresh()}
        />
    );
}
