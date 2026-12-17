import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useEmailDraftGuard } from '../app/admin/communication/inbox/useEmailDraftGuard';
import { KnowledgeLayout } from '../app/admin/knowledge/KnowledgeLayout';
import { KnowledgeNavPreview } from '../app/admin/knowledge/KnowledgeNavPreview';
import type { Summary } from '../app/admin/knowledge/knowledgeModel';
import { AdminDesktopFrame } from '../components/admin/navigation/AdminDesktopFrame';
import { AdminPageCardHeader } from '../components/admin/navigation/AdminPageCardHeader';
import { AdminPageHeaderProvider } from '../components/admin/navigation/AdminPageHeaderProvider';
import { DesktopNavProvider } from '../components/admin/navigation/DesktopNavProvider';

const section = {
    id: 'team',
    name: 'Upute',
    canEdit: true,
    canManage: true,
    restricted: true,
};
const guide: Summary = {
    id: 'guide',
    sectionId: section.id,
    title: 'Priručnik',
    kind: 'page',
    version: 1,
    updatedAt: new Date(),
    parentId: null,
    trashedAt: null,
    tags: [],
    position: 0,
};
const pages = [
    guide,
    { ...guide, id: 'child', title: 'Sjetva', parentId: guide.id },
];
const success = async (id: string) => ({ ok: true as const, item: { id } });

export function KnowledgeAdminNavHarness({
    onCreate,
}: {
    onCreate: (parentId: string | null) => void;
}) {
    return (
        <PathnameContext.Provider value="/admin/knowledge/child">
            <DesktopNavProvider>
                <AdminDesktopFrame>
                    <AdminPageHeaderProvider>
                        <AdminPageCardHeader />
                        <main>
                            <KnowledgeLayout
                                base="/admin/knowledge"
                                section={section}
                                sections={[section]}
                                preferenceScope="test-team"
                                related=""
                                rows={pages}
                                selected="child"
                                view="document"
                                moveAction={async () => ({ ok: true })}
                                commands={{
                                    rename: success,
                                    duplicate: success,
                                    trash: success,
                                }}
                                onCreateChild={(page) => onCreate(page.id)}
                                onCreateRoot={() => onCreate(null)}
                                searchAction={async () => []}
                            >
                                Sadržaj dokumenta
                            </KnowledgeLayout>
                        </main>
                    </AdminPageHeaderProvider>
                </AdminDesktopFrame>
            </DesktopNavProvider>
        </PathnameContext.Provider>
    );
}

export function OtherModuleHarness({
    request,
    draft = false,
}: {
    request: () => Promise<boolean | null>;
    draft?: boolean;
}) {
    useEmailDraftGuard(draft);
    return (
        <PathnameContext.Provider value="/admin/projects">
            <DesktopNavProvider>
                <AdminDesktopFrame
                    loadKnowledgeNavigationAction={async () => {
                        const result = await request();
                        if (result === null) return null;
                        if (!result) throw new Error('Offline');
                        return (
                            <KnowledgeNavPreview
                                section={section}
                                sections={[section]}
                                preferenceScope="test-preview"
                                rows={pages}
                                searchAction={async () => []}
                            />
                        );
                    }}
                >
                    <AdminPageHeaderProvider>
                        <AdminPageCardHeader />
                        <main>Projekti</main>
                    </AdminPageHeaderProvider>
                </AdminDesktopFrame>
            </DesktopNavProvider>
        </PathnameContext.Provider>
    );
}
