import 'server-only';
import { createHash } from 'node:crypto';
import { listPlannerItems, readKnowledge } from '@gredice/storage';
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
export async function getPlannerData(kind: 'project' | 'social') {
    const { userId } = await auth(['admin']);
    return listPlannerItems({ userId, admin: true }, kind);
}
