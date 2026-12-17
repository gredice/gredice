'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { saveKnowledge, trashKnowledge } from '../knowledge/actions';
import { changePersonalView } from '../knowledge/personalViewActions';
import {
    type SocialPlannerData,
    SocialPlannerWorkspace,
} from './SocialPlannerWorkspace';

export function SocialPlanner(data: SocialPlannerData) {
    const router = useRouter();
    const hasPublishing = Boolean(data.publishing);
    useEffect(() => {
        if (!hasPublishing) return;
        // The publishing queue or another tab may have sent a post while away.
        function refreshOnReturn() {
            if (document.visibilityState === 'visible') router.refresh();
        }
        document.addEventListener('visibilitychange', refreshOnReturn);
        return () =>
            document.removeEventListener('visibilitychange', refreshOnReturn);
    }, [hasPublishing, router]);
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
