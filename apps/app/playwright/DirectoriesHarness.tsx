import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { DirectoriesClient } from '../app/admin/directories/DirectoriesClient';
import { NavContext } from '../components/admin/navigation/NavContext';
import { NavItem } from '../components/admin/navigation/NavItem';
import { KnownPages } from '../src/KnownPages';

const base = {
    icon: null,
    order: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    isDeleted: false,
};

const entity = {
    ...base,
    parentId: null,
    hierarchyOrder: 0,
    isRoot: true,
    categoryId: 3,
    inventorySourceAttributeDefinitionId: null,
};

export function DirectoriesHarness() {
    return (
        <PathnameContext.Provider value={KnownPages.Directories}>
            <NavContext.Provider
                value={{
                    categorizedTypes: [
                        {
                            ...base,
                            id: 3,
                            name: 'garden',
                            label: 'Vrt i voćke',
                            entityTypes: [
                                {
                                    ...entity,
                                    id: 7,
                                    name: 'fertilizer',
                                    label: 'Gnojiva i đubriva',
                                },
                                {
                                    ...entity,
                                    id: 8,
                                    name: 'pests',
                                    label: 'Štetnici',
                                },
                            ],
                        },
                    ],
                    uncategorizedTypes: [],
                    shadowTypes: [],
                    pendingCmsPagesReviewCount: 5,
                    pendingAchievementsCount: 0,
                    pendingApprovalTasksCount: 0,
                    pendingCommunityEditRequestsCount: 0,
                    unconfirmedScheduleTasksCount: 0,
                    quickActions: [],
                }}
            >
                <NavItem
                    href={KnownPages.CmsPages}
                    label="Stranice"
                    icon={null}
                    badge={5}
                />
                <DirectoriesClient />
            </NavContext.Provider>
        </PathnameContext.Provider>
    );
}
