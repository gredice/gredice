import { auth } from '../../../lib/auth/auth';
import { KnowledgeWorkspace } from './KnowledgeWorkspace';
import type { KnowledgeQuery } from './knowledgeModel';

export const dynamic = 'force-dynamic';
export const metadata = {
    robots: { index: false, follow: false },
    title: 'Baza znanja',
};
export default async function KnowledgePage({
    searchParams,
}: {
    searchParams: Promise<KnowledgeQuery>;
}) {
    const { userId } = await auth(['admin']);
    return (
        <KnowledgeWorkspace
            adminActor={{ userId, admin: true }}
            query={await searchParams}
        />
    );
}
