'use client';

import { IconButton } from '@gredice/ui/IconButton';
import { Add } from '@gredice/ui/icons';
import { useState } from 'react';
import { useCloseAdminMenu } from '../../../components/admin/navigation/AdminNavPanelContext';
import { KnownPages } from '../../../src/KnownPages';
import type { searchKnowledge } from './actions';
import { KnowledgeSearchDialog } from './KnowledgeSearch';
import { KnowledgeSidebar, type SidebarProps } from './KnowledgeSidebar';
import type { Summary } from './knowledgeModel';
import { newKnowledgePage } from './knowledgeNewPage';
import { useKnowledgePreferences } from './useKnowledgePreferences';

// The page behind the sidebar may have an unsent draft. Use a normal
// link so its navigation guard can cancel before the drawer closes.
function CreateLink({ sectionId, row }: { sectionId: string; row?: Summary }) {
    const [href] = useState(() =>
        newKnowledgePage({
            base: KnownPages.Knowledge,
            sectionId,
            parentId: row?.id,
        }),
    );
    return (
        <IconButton
            title={
                row
                    ? `Dodaj podstranicu · ${row.title}`
                    : 'Dodaj u glavni sadržaj'
            }
            size="xs"
            href={href}
            prefetch={false}
        >
            <Add className="size-4" />
        </IconButton>
    );
}

export function KnowledgeNavPreview({
    section,
    sections,
    rows,
    preferenceScope,
    searchAction,
}: Pick<SidebarProps, 'section' | 'sections' | 'rows'> & {
    preferenceScope: string;
    searchAction: typeof searchKnowledge;
}) {
    const close = useCloseAdminMenu();
    const { favorites, visits, toggleFavorite } = useKnowledgePreferences(
        preferenceScope,
        rows,
    );
    const [search, setSearch] = useState(false);
    const base = KnownPages.Knowledge;

    return (
        <div className="ph-no-capture h-full min-w-0">
            <KnowledgeSidebar
                base={base}
                section={section}
                sections={sections}
                rows={rows}
                view=""
                related=""
                visits={visits}
                favorites={favorites}
                onFavorite={toggleFavorite}
                unread={0}
                createLink={
                    section.canEdit
                        ? (row) => (
                              <CreateLink sectionId={section.id} row={row} />
                          )
                        : undefined
                }
                onSearch={() => setSearch(true)}
            />
            <KnowledgeSearchDialog
                open={search}
                onOpenChange={setSearch}
                base={base}
                searchAction={searchAction}
                quickRows={rows}
                visits={visits}
                favorites={favorites}
                onOpen={close}
            />
        </div>
    );
}
