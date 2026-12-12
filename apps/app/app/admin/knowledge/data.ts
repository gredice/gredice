import 'server-only';
import { listPlannerItems, readKnowledge } from '@gredice/storage';
import { auth } from '../../../lib/auth/auth';

export const knowledgeRoles = ['admin', 'farmer', 'user'];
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
