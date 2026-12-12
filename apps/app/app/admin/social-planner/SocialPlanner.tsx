'use client';

import { useRouter } from 'next/navigation';
import { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import {
    type SocialPlannerData,
    SocialPlannerWorkspace,
} from './SocialPlannerWorkspace';

export function SocialPlanner(data: SocialPlannerData) {
    const router = useRouter();
    return (
        <SocialPlannerWorkspace
            {...data}
            saveKnowledge={saveKnowledge}
            trashKnowledge={trashKnowledge}
            refresh={() => router.refresh()}
            openComposer={(url) => router.push(url)}
        />
    );
}
