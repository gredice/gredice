'use client';

import { useRouter } from 'next/navigation';
import { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import { changePersonalView } from '../knowledge/personalViewActions';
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
            personalViewAction={changePersonalView}
            refresh={() => router.refresh()}
            openComposer={(url) => router.push(url)}
        />
    );
}
