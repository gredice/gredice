import 'server-only';
import { createHash } from 'node:crypto';
import {
    listPlannerItems,
    readKnowledge,
    readKnowledgePersonalViews,
    readPlannerLanding,
} from '@gredice/storage';
import type {
    KnowledgeItem,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { auth } from '../../../lib/auth/auth';

export const knowledgeRoles = ['admin', 'farmer', 'user'];
export function knowledgePreferenceScope(userId: string, sectionId: string) {
    return createHash('sha256')
        .update(JSON.stringify([userId, sectionId]))
        .digest('hex');
}
export async function knowledgeActor() {
    const { userId, user } = await auth(knowledgeRoles);
    return { userId, admin: user.role === 'admin' };
}
export async function getKnowledgeDetail(id: string) {
    return readKnowledge(await knowledgeActor(), id);
}
export async function plannerViewData(
    actor: Awaited<ReturnType<typeof knowledgeActor>>,
    section: KnowledgeSection,
    kind: 'project' | 'social',
    landing?: KnowledgeItem,
) {
    const { userId } = actor;
    const parent =
        landing ?? (await readPlannerLanding(actor, section.id, kind));
    if (!parent || parent.trashedAt) return;
    return {
        parent,
        scope: knowledgePreferenceScope(userId, section.id),
        canEdit: section.canEdit,
        personal: await readKnowledgePersonalViews(actor, {
            sectionId: section.id,
            databaseId: parent.id,
            hostId: parent.id,
            slot: -1,
        }),
    };
}

export async function getPlannerData(kind: 'project' | 'social') {
    const { userId } = await auth(['admin']);
    return listPlannerItems({ userId, admin: true }, kind);
}
