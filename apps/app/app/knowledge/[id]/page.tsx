import { KnowledgeWorkspace } from '../../admin/knowledge/KnowledgeWorkspace';
import type { KnowledgeQuery } from '../../admin/knowledge/knowledgeModel';

export const dynamic = 'force-dynamic';
export const metadata = {
    robots: { index: false, follow: false },
    title: 'Baza znanja',
};
export default async function KnowledgePage({
    searchParams,
    params,
}: {
    searchParams: Promise<KnowledgeQuery>;
    params: Promise<{ id: string }>;
}) {
    return (
        <main className="mx-auto w-full min-w-0 p-3 md:px-5">
            <KnowledgeWorkspace
                query={await searchParams}
                id={(await params).id}
            />
        </main>
    );
}
