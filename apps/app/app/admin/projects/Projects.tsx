'use client';

import { useRouter } from 'next/navigation';
import { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import { changePersonalView } from '../knowledge/personalViewActions';
import { type ProjectData, ProjectWorkspace } from './ProjectWorkspace';

export function Projects(props: ProjectData) {
    const router = useRouter();
    return (
        <ProjectWorkspace
            {...props}
            save={saveKnowledge}
            trash={trashKnowledge}
            personalViewAction={changePersonalView}
            refresh={() => router.refresh()}
        />
    );
}
